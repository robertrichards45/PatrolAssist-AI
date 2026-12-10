from dataclasses import replace
from datetime import date
from decimal import Decimal as D
import pytest
from app.leave_domain import Category, Entry, EntryKind as K, Ledger, LeaveError, Scope, Unit

DAY = date(2026, 12, 7)
LATER = date(2026, 12, 8)
HR = Scope('demo-agency', 'member-a', 'hr-a', True)
SELF = Scope('demo-agency', 'member-a', 'member-a')

def ledger():
    return Ledger(HR.tenant, HR.member, 'annual', Unit.HOURS)

def entry(id='opening', quantity='80', kind=K.OPENING, **kw):
    data = dict(id=id, tenant=HR.tenant, member=HR.member, bucket='annual', unit=Unit.HOURS,
                kind=kind, quantity=D(quantity), effective=DAY, actor=HR.actor,
                source='fictional HR record', reason='synthetic test')
    data.update(kw)
    return Entry(**data)

@pytest.mark.parametrize('unit, increment, accepted', [(Unit.HOURS, '0.25', '12.5'), (Unit.DAYS, '0.5', '1.5'), (Unit.HOURS, '1', '12')])
def test_configurable_units(unit, increment, accepted):
    c = Category('demo', 'custom', 1, 'Custom agency category', unit, D(increment), DAY, 'demo policy', True)
    c.validate_quantity(D(accepted))
    with pytest.raises(LeaveError): c.validate_quantity(D('0.13'))

@pytest.mark.parametrize('amount', ['0','-1','NaN','Infinity'])
def test_invalid_quantity(amount):
    c = Category('demo', 'custom', 1, 'Custom', Unit.HOURS, D('0.25'), DAY, '')
    with pytest.raises(LeaveError): c.validate_quantity(D(amount))

def test_category_default_disabled_and_policy_required():
    c = Category('demo','military-duty',1,'Military duty',Unit.HOURS,D('1'),DAY,'')
    assert not c.enabled
    with pytest.raises(LeaveError): replace(c, enabled=True)

def test_opening_charge_accrual_and_future_as_of():
    a = ledger().append(HR, entry())
    b = a.append(HR, entry('use','-12.5',K.USED,request_id='req-1'), approved_request=approved('req-1','12.5'))
    c = b.append(HR, entry('accrue','4',K.ACCRUAL,effective=LATER))
    assert a.balance_as_of(SELF, DAY) == D('80')
    assert c.balance_as_of(SELF, DAY) == D('67.5')
    assert c.balance_as_of(SELF, LATER) == D('71.5')

@pytest.mark.parametrize('scope', [Scope('other','member-a','hr-a',True),Scope('demo-agency','other','hr-a',True)])
def test_cross_scope_denied(scope):
    with pytest.raises(LeaveError): ledger().append(scope, entry())
    with pytest.raises(LeaveError): ledger().balance_as_of(scope, DAY)

def test_member_cannot_adjust():
    with pytest.raises(LeaveError): ledger().append(SELF, entry())

@pytest.mark.parametrize('field,value',[('tenant','other'),('member','other'),('bucket','sick'),('unit',Unit.DAYS),('actor','imposter')])
def test_entry_scope_and_actor(field,value):
    with pytest.raises(LeaveError): ledger().append(HR, replace(entry(), **{field:value}))

def test_idempotency_and_conflict():
    a = ledger().append(HR, entry())
    assert a.append(HR, entry()) is a
    with pytest.raises(LeaveError): a.append(HR, entry(quantity='81'))
    with pytest.raises(LeaveError): a.append(HR, entry('second'))

def test_charge_requires_request_and_no_duplicate_charge():
    with pytest.raises(LeaveError): entry('use','-8',K.USED)
    a = ledger().append(HR, entry()).append(HR, entry('use','-8',K.USED,request_id='r'), approved_request=approved('r','8'))
    with pytest.raises(LeaveError): a.append(HR, entry('use-2','-8',K.USED,request_id='r'), approved_request=approved('r','8'))

def test_reversal_preserves_original_history():
    a = ledger().append(HR, entry()).append(HR, entry('use','-8',K.USED,request_id='r'), approved_request=approved('r','8'))
    b = a.append(HR, entry('reverse','8',K.REVERSAL,reverses='use',effective=LATER))
    assert b.balance_as_of(SELF, DAY) == D('72')
    assert b.balance_as_of(SELF, LATER) == D('80')
    assert len(b.entries) == 3
    with pytest.raises(LeaveError): b.append(HR, entry('reverse-2','8',K.REVERSAL,reverses='use',effective=LATER))

@pytest.mark.parametrize('target,amount',[('missing','8'),('use','7')])
def test_invalid_reversal(target,amount):
    a = ledger().append(HR, entry()).append(HR, entry('use','-8',K.USED,request_id='r'), approved_request=approved('r','8'))
    with pytest.raises(LeaveError): a.append(HR, entry('reverse',amount,K.REVERSAL,reverses=target))

@pytest.mark.parametrize('kind,amount',[(K.OPENING,'-1'),(K.ACCRUAL,'-1'),(K.EXPIRATION,'1'),(K.USED,'1'),(K.ADJUSTMENT,'NaN'),(K.ADJUSTMENT,'0')])
def test_invalid_ledger_amounts(kind,amount):
    with pytest.raises(LeaveError): entry('invalid',amount,kind,request_id='r')

from app.leave_domain import LeaveRequest, RequestStatus as S

def category(**kw):
    data = dict(tenant=SELF.tenant,code='annual',version=1,label='Annual',unit=Unit.HOURS,
                increment=D('0.25'),effective=DAY,source='fictional policy',enabled=True)
    data.update(kw)
    return Category(**data)

def request():
    return LeaveRequest.submit(SELF, category(), 'request-1', D('12.5'), LATER, LATER, DAY)

def test_submit_and_decide_without_balance_change():
    a = ledger().append(HR, entry())
    r = request()
    approved = r.transition(HR,S.APPROVED,LATER,'Approved in synthetic exercise',1,delegated_approval=True)
    assert r.status == S.PENDING and approved.status == S.APPROVED
    assert len(approved.events) == 2 and approved.category_version == 1
    assert a.balance_as_of(SELF,LATER) == D('80')

@pytest.mark.parametrize('c',[category(enabled=False),category(effective=date(2027,1,1)),category(tenant='other')])
def test_unavailable_category(c):
    with pytest.raises(LeaveError): LeaveRequest.submit(SELF,c,'r',D('12.5'),LATER,LATER,DAY)

@pytest.mark.parametrize('scope,delegated',[(SELF,True),(HR,False),(Scope('other','member-a','supervisor'),True),(Scope('demo-agency','other','supervisor'),True)])
def test_decision_permission(scope,delegated):
    with pytest.raises(LeaveError): request().transition(scope,S.APPROVED,LATER,'decision',1,delegated_approval=delegated)

def test_withdraw_and_no_redecision():
    r = request()
    with pytest.raises(LeaveError): r.transition(HR,S.WITHDRAWN,LATER,'withdraw',1)
    w = r.transition(SELF,S.WITHDRAWN,LATER,'changed plans',1)
    with pytest.raises(LeaveError): w.transition(HR,S.APPROVED,LATER,'approval',2,delegated_approval=True)

def test_stale_revision_and_reason():
    r = request()
    with pytest.raises(LeaveError): r.transition(HR,S.DENIED,LATER,'decision',0,delegated_approval=True)
    with pytest.raises(LeaveError): r.transition(HR,S.DENIED,LATER,'',1,delegated_approval=True)
    assert r.transition(HR,S.DENIED,LATER,'fictional reason',1,delegated_approval=True).status == S.DENIED


def approved(request_id, amount):
    r = LeaveRequest.submit(SELF, category(), request_id, D(amount), DAY, DAY, DAY)
    return r.transition(HR,S.APPROVED,DAY,'Synthetic approval',1,delegated_approval=True)

@pytest.mark.parametrize('candidate',[None, 'pending', 'wrong_id', 'wrong_qty', 'wrong_bucket', 'future_end', 'wrong_tenant'])
def test_charge_must_match_approved_request(candidate):
    r = approved('r','8')
    if candidate is None: r = None
    elif candidate == 'pending': r = replace(r,status=S.PENDING)
    elif candidate == 'wrong_id': r = replace(r,id='other')
    elif candidate == 'wrong_qty': r = replace(r,quantity=D('9'))
    elif candidate == 'wrong_bucket': r = replace(r,bucket='sick')
    elif candidate == 'future_end': r = replace(r,end=LATER)
    elif candidate == 'wrong_tenant': r = replace(r,tenant='other')
    a = ledger().append(HR,entry())
    with pytest.raises(LeaveError): a.append(HR,entry('use','-8',K.USED,request_id='r'),approved_request=r)
