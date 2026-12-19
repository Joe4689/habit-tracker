from __future__ import annotations

from sqlalchemy import create_engine

from alembic import context
from app.models import Base

config = context.config
target_metadata = Base.metadata


def run() -> None:
    engine = config.attributes.get("engine")
    if engine is None:  # Command-line use: alembic.ini's URL.
        engine = create_engine(config.get_main_option("sqlalchemy.url") or "")
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=True,  # SQLite needs table rebuilds for most ALTERs.
        )
        with context.begin_transaction():
            context.run_migrations()
        connection.commit()


run()
