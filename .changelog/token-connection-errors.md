fix(client): raise APIConnectionError when a token request loses its connection

A request for an access token, for workload identity federation or a saved login, used to raise `WorkloadIdentityError` when it couldn't reach the token endpoint, and the runtime's own error, which on Node is `TypeError: terminated`, when the connection dropped part-way through the response.
It now raises `APIConnectionError`, with the original error as its `cause`.
The `cause` is left out if the request never got a response and the base URL holds an `@`, because the error can quote the URL and its password.
Code that catches `WorkloadIdentityError` to handle a failed connection should check for `APIConnectionError` instead.
A token request that the token endpoint refuses still raises `WorkloadIdentityError`.
