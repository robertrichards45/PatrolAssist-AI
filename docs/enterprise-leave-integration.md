# Enterprise leave integration (configuration layer)

Partial evidence for PA-66/67/69. Adds organization-owned versioned category configuration using the existing SQLAlchemy/Alembic stack. Only trusted server code may call the service, which checks current organization membership and requires org_admin for writes. All fixtures are synthetic. No routes, mobile navigation, employee leave records, payroll or deployment are enabled. Agencies must supply approved policy references; there are no universal entitlement rules or seeded leave balances.

Version history is preserved; disabled versions disappear from the as-of catalog without falling back to an older active version. Units and balance bucket identity cannot change in place. Increments are exact scaled decimals. The caller owns transaction boundaries. PostgreSQL row locks and the uniqueness constraint protect version publication; real PostgreSQL concurrency, organization deletion/retention, audit policy, explicit agency authorization and production API integration remain release gates. SQLite integration tests are not proof of PostgreSQL concurrency. Do not activate with real personnel data.

AI-specific tests remain deferred. Retain the full 850-item checklist; do not close complete requirements on this partial layer.
