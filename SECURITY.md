# Security Policy — kidpen.space MVP

## Reporting a Vulnerability

**DO NOT** create a GitHub issue for security vulnerabilities.

Please report security vulnerabilities to **security@kidpen.space** with the following information:

1. Description of the vulnerability
2. Steps to reproduce
3. Potential impact
4. Suggested fix (if any)

We will respond within 48 hours and aim to resolve critical issues within 7 days.

## Security Measures

### Data Protection
- All PII is encrypted at rest using `pgcrypto` with Supabase Vault
- Row-Level Security (RLS) policies enforce access control at the database level
- Audit logs track all administrative actions

### Authentication & Authorization
- Supabase Auth with JWT tokens
- Role-based access control (student, teacher, parent, admin)
- Parental consent required for users under 13 (PDPA/COPPA compliance)

### API Security
- Rate limiting on all endpoints
- Input validation via Zod schemas
- SQL injection prevention via parameterized queries
- XSS prevention via React's built-in escaping

### Infrastructure
- Secrets managed via Supabase Vault
- No secrets in code or CI/CD logs
- Regular dependency audits (npm audit, pip-audit)

## Security Checklist

- [ ] All migrations include RLS policies
- [ ] No hex colors in learner surfaces (Constitution VII)
- [ ] All user input validated and sanitized
- [ ] Audit logging enabled for admin actions
- [ ] Regular security updates applied

## Compliance

- **PDPA** (Thailand Personal Data Protection Act)
- **COPPA** (Children's Online Privacy Protection Act)
- **GDPR** (General Data Protection Regulation) - where applicable

## Contact

For security concerns: **security@kidpen.space**
