fix(aws): reuse temporary AWS credentials across requests

`AnthropicAws` looked up AWS credentials again for every request, which meant a call to STS, SSO, the container or instance metadata endpoint, or `credential_process` each time. Credentials from the default chain that have an expiry are now kept on the client until five minutes before they expire, and shared with `withOptions()` copies that use the same profile. They are also dropped after a 401 or 403 response: that request still fails, and the next one looks them up again. Requests that start within ten seconds of a pending lookup wait for it.

A change to `AWS_PROFILE`, `AWS_ROLE_ARN` or similar variables now takes effect at the next lookup, or on a new client. Keys in `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` are still read for every request, and credentials with no expiry are not kept. To control caching yourself, pass `providerChainResolver`, which is still called for every request.
