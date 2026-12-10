from concurrent.futures import ThreadPoolExecutor
import pytest
from app.security import RateLimiter,hash_password,verify_password,new_token,token_hash
from app import security

@pytest.fixture(scope='module')
def stored():return hash_password('synthetic password')

def test_valid_legacy_hash(stored):
    assert verify_password('synthetic password',stored)
    assert not verify_password('wrong',stored)

@pytest.mark.parametrize('transform',[lambda s:s.replace('scrypt','other'),lambda s:s.replace('$','',1),lambda s:s+'00',lambda s:'scrypt$00$' + s.split('$')[2],lambda s:s.replace(s.split('$')[1],'z'*32),lambda s:None])
def test_malformed_hash(stored,transform):
    assert not verify_password('synthetic password',transform(stored))

@pytest.mark.parametrize('limit,window',[(0,1),(1,0),(-1,1),(True,1),(1,1.5)])
def test_invalid_limiter(limit,window):
    with pytest.raises(ValueError):RateLimiter(limit,window)

def test_atomic_limit_under_concurrency():
    limiter=RateLimiter(10,60)
    with ThreadPoolExecutor(max_workers=24) as pool: results=list(pool.map(lambda _:limiter.allow('same'),range(200)))
    assert sum(results)==10
    assert limiter.allow('different')

def test_exact_expiry(monkeypatch):
    now=[100.0];monkeypatch.setattr(security.time,'monotonic',lambda:now[0]);limiter=RateLimiter(1,10)
    assert limiter.allow('k');now[0]=109.999;assert not limiter.allow('k');now[0]=110.0;assert limiter.allow('k')

def test_token_hash_unchanged():
    token,digest,expiry=new_token();assert token_hash(token)==digest and token!=digest and expiry.tzinfo is not None
