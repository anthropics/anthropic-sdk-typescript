docs(readme): pass a resource name, not a hostname, as `resource`

The examples passed a hostname, which the client would turn into a base URL that doesn't exist. The "Using Model Deployments" section is gone, because the client has no deployment routing.
