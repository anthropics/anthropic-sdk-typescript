fix(client): raise APIConnectionError when a Google token request loses its connection

A request to Google for an access token used to raise google-auth-library's `GaxiosError` when its connection dropped.
It now raises `APIConnectionError`, with that error as its `cause`.
A token request that Google refuses still raises `GaxiosError`.
