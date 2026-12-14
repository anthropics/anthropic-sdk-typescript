fix(vertex): avoid an unhandled rejection when Google credentials fail to load

The failure still reaches the first request as an `APIConnectionError`.
