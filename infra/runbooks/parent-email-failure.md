# Runbook: Parent Email Delivery Failure

## Trigger

**Grafana Alert**: `email_delivery_failure{type="parent_notification"} > 5%`
**Sentry Issue**: `Failed to send parent email`

## Severity

**P2** - Compliance risk if parents can't receive notifications

## Why This Matters

Parental consent notifications are legally required for student data processing.
Failure to deliver may create compliance issues under PDPA.

## Response Timeline

### 0-5 Minutes: Assess Scope

1. **Check email dashboard**
   ```bash
   open http://grafana.kidpen.space/d/email-stats
   ```

2. **Identify failure type**
   ```bash
   # Check recent failures in logs
   kubectl logs -n workers -l app=email-worker --since=10m | grep -E "(failed|bounced|rejected)"

   # Check Supabase email logs
   psql $DATABASE_URL -c "
     SELECT sent_at, recipient, subject, status, error_message
     FROM email_log
     WHERE sent_at > NOW() - INTERVAL '1 hour'
       AND status != 'delivered'
     ORDER BY sent_at DESC
     LIMIT 20;
   "
   ```

3. **Check email provider status**
   ```bash
   # Check Resend/Postmark status
   curl -I https://resend.com/status

   # Check API key validity
   curl -X GET https://api.resend.com/emails \
     -H "Authorization: Bearer $RESEND_API_KEY"
   ```

### 5-15 Minutes: Diagnose

1. **Common failure causes**

   a. **Invalid email addresses**
   ```sql
   -- Find parents with invalid emails
   SELECT id, email, validation_error
   FROM parent_emails
   WHERE validation_error IS NOT NULL
      OR email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$';
   ```

   b. **Bounced emails**
   ```sql
   -- Check bounce history
   SELECT recipient, bounce_type, COUNT(*)
   FROM email_bounces
   WHERE created_at > NOW() - INTERVAL '30 days'
   GROUP BY recipient, bounce_type;
   ```

   c. **Domain blocks (spam filters)**
   ```bash
   # Check if emails are being marked as spam
   kubectl logs -n workers -l app=email-worker --since=1h | grep -i spam
   ```

   d. **API rate limits**
   ```bash
   # Check rate limit status
   curl -I https://api.resend.com/sending-limits
   ```

2. **Test email delivery**
   ```bash
   # Send test email to yourself
   curl -X POST https://api.resend.com/emails \
     -H "Authorization: Bearer $RESEND_API_KEY" \
     -H "Content-Type: application/json" \
     -d '{
       "from": "Kidpen <noreply@kidpen.space>",
       "to": ["your-email@domain.com"],
       "subject": "Test Email",
       "html": "<p>Test</p>"
     }'
   ```

### 15-30 Minutes: Fix

#### If API key issue
```bash
# Rotate API key in Resend dashboard
# Then update secret
kubectl patch secret email-secrets \
  -p '{"data":{"RESEND_API_KEY":"<new_key_base64>"}}'

# Restart email worker
kubectl rollout restart deployment/email-worker -n workers
```

#### If bounced addresses
```sql
-- Mark bounced emails for review
UPDATE parent_emails
SET status = 'bounced', updated_at = NOW()
WHERE email IN (
  SELECT DISTINCT recipient FROM email_bounces
  WHERE created_at > NOW() - INTERVAL '7 days'
);

-- Re-validate via email verification flow
UPDATE parent_emails
SET verification_sent_at = NOW(),
    status = 'pending_verification'
WHERE status = 'bounced';
```

#### If rate limited
```bash
# Wait for rate limit reset and retry
sleep 60

# Manually retry failed emails
psql $DATABASE_URL -c "
  SELECT retry_failed_emails();
"
```

#### If domain blocked
```bash
# Check email authentication records
dig TXT kidpen.space
# Ensure SPF, DKIM, DMARC are set up correctly

# Verify in Resend dashboard
open https://resend.com/domains/kidpen.space
```

### 30-60 Minutes: Recover Failed Emails

1. **Retry failed emails**
   ```bash
   # Get count of pending retries
   psql $DATABASE_URL -c "SELECT COUNT(*) FROM email_queue WHERE status = 'failed';"

   # Process retry queue
   kubectl exec -n workers deployment/email-worker -- python -c "
     from workers.email_worker import process_retry_queue
     process_retry_queue()
   "
   ```

2. **Send manual notifications for critical emails**
   ```sql
   -- Find parents who didn't receive consent requests
   SELECT p.id, p.email, s.name as student_name
   FROM parents p
   JOIN students s ON s.parent_id = p.id
   WHERE s.consent_status = 'pending'
     AND p.status = 'active'
     AND NOT EXISTS (
       SELECT 1 FROM email_log e
       WHERE e.recipient = p.email
         AND e.subject LIKE '%consent%'
         AND e.sent_at > NOW() - INTERVAL '24 hours'
     );
   ```

3. **Alternative: SMS fallback for urgent notifications**
   ```bash
   # If phone numbers available, send SMS via Twilio
   kubectl exec -n workers deployment/notification-worker -- python -c "
     from workers.notification import send_sms_alternative
     send_sms_alternative('<parent_phone>', '<message>')
   "
   ```

## Compliance Considerations

1. **Document the incident**
   ```bash
   echo "Email outage $(date)
   Duration: <X> minutes
   Affected: <N> emails
   Re-sent: <M> emails
   Compliance impact: <None/Low/High>" >> /incident-log/email-outages.md
   ```

2. **Notify compliance team if needed**
   - If outage > 2 hours
   - If parents missed legally required notifications
   - If PDPA breach possible

## Prevention

1. **Monitor email health**
   - Set alerts at 2% failure rate
   - Track bounce rate trend

2. **Validate emails on input**
   ```sql
   -- Use email validation service
   CREATE OR REPLACE FUNCTION validate_email(email TEXT)
   RETURNS BOOLEAN AS $$
     SELECT email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
   $$ LANGUAGE SQL;
   ```

3. **Set up email verification flow**
   - Send verification on parent signup
   - Re-verify periodically

## Contacts

- **Email Provider**: Resend support (support@resend.com)
- **SMS Fallback**: Twilio support
- **Compliance**: @legal-team
- **On-call**: @oncall