# Runbook: Model Fallback Failure Response

## Trigger

**Grafana Alert**: `model_fallback_failure == 1`
**Symptom**: After primary model fails, fallback model also fails

## Severity

**P1** - Complete service outage for affected requests

## What This Means

The system attempted to use a fallback model (e.g., Gemini 2.5 Flash when Qwen3 fails)
but the fallback also failed. Users receive errors instead of responses.

## Response Timeline

### 0-3 Minutes: Immediate Assessment

1. **Acknowledge alert**
   ```bash
   pd incident ack <incident_id>
   /incident ack "Model fallback failed - investigating"
   ```

2. **Check provider status**
   ```bash
   # Check OpenRouter/NVIDIA status
   curl -I https://openrouter.ai/api/v1/models

   # Check liteLLM proxy
   kubectl logs -n ml -l app=liteLLM --tail=100 | grep -i error
   ```

3. **Check available models**
   ```bash
   curl http://liteLLM:4000/v1/model_list
   ```

### 3-10 Minutes: Attempt Recovery

1. **Try manual fallback switch**
   ```bash
   # List available models
   curl http://liteLLM:4000/v1/model_list | jq '.data[].id'

   # Force specific model
   curl -X POST http://api:8000/v1/admin/models/switch \
     -H "Authorization: Bearer $ADMIN_KEY" \
     -d '{"target_model": "claude-sonnet-4-20250514"}'
   ```

2. **Test model manually**
   ```bash
   # Direct API test
   curl -X POST https://openrouter.ai/api/v1/chat/completions \
     -H "Authorization: Bearer $OPENROUTER_KEY" \
     -d '{
       "model": "anthropic/claude-sonnet-4",
       "messages": [{"role": "user", "content": "test"}]
     }'
   ```

3. **Restart liteLLM if needed**
   ```bash
   kubectl rollout restart deployment/liteLLM -n ml
   ```

### 10-20 Minutes: Implement Workaround

1. **If all cloud models down, enable offline mode**
   ```bash
   # Enable degraded UI for all users
   kubectl patch configmap/api-config \
     -p '{"data":{"DEGRADED_MODE":"true","DEGRADED_REASON":"model_outage"}}'

   # This will show offline banner to users
   ```

2. **Queue requests for retry**
   ```bash
   # Check if requests are queued
   kubectl logs -n workers -l app=chat-worker --tail=50

   # Force retry queue processing
   kubectl exec -n workers deployment/chat-worker -- python -c "from workers import process_queue; process_queue.retry_all()"
   ```

3. **Test with cached responses if available**
   ```sql
   -- Check for recent cached responses
   SELECT * FROM cached_responses
   WHERE created_at > NOW() - INTERVAL '1 hour'
   LIMIT 10;
   ```

### 20-45 Minutes: Notify & Document

1. **Update status page**
   ```
   Status: Partial Outage
   Affected: Chat responses
   ETA: Investigating
   ```

2. **Document root cause**
   ```
   Incident: Model Fallback Failure
   Time: <timestamp>
   Primary model: <model>
   Fallback model: <model>
   Root cause: <provider outage/network issue>
   Resolution: <steps>
   ```

## Fallback Chain

The system attempts models in this order:
1. Primary: Qwen3-32B (OpenRouter)
2. Fallback 1: Gemini 2.5 Flash (Google AI)
3. Fallback 2: Claude Sonnet 4 (Anthropic Direct)
4. Fallback 3: Return cached response if available
5. Ultimate fallback: Degraded mode UI

## Prevention

1. **Monitor all provider endpoints**
   ```bash
   # Add health checks for each provider
   curl -f http://liteLLM:4000/health || echo "LITE_LLM_DOWN"
   ```

2. **Test fallback chain weekly**
   ```bash
   # Run fallback test
   pytest tests/integration/test_model_fallback.py -v
   ```

3. **Maintain multiple provider accounts**
   - OpenRouter primary
   - Google AI Studio backup
   - Anthropic API backup

## Contacts

- **LLM Providers**:
  - OpenRouter: support@openrouter.ai
  - Anthropic: support@anthropic.com
  - Google: https://pai.google/cloud/support

- **On-call**: @oncall
- **ML Team**: @ml-team