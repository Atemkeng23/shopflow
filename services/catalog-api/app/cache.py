import os

from redis import Redis


def create_redis_client() -> Redis:
    return Redis.from_url(
        os.environ["REDIS_URL"],
        socket_connect_timeout=0.5,
        socket_timeout=0.5,
    )
