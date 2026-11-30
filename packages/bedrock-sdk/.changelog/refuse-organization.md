fix(bedrock): refuse the Admin API with a clear error

`organization` is no longer on the type of `AnthropicBedrock['beta']`, and reading it throws an `AnthropicError`.
