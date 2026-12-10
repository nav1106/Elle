"""Saved documents, versions and comparisons for signed-in users.

DATABASE_URL points at Postgres (Supabase in hosting). Without it, a local SQLite
file is used, so the app and tests run with no database server.

On Postgres the tables live in their own schema, "elle", not "public": Supabase
publishes the public schema through its REST API with the browser's anon key, and
these tables hold uploaded contracts. Row level security is switched on as well,
with no policies, so even an exposed table would return nothing to that API. The
backend connects as the table owner and checks ownership itself on every query.
"""
from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import (JSON, DateTime, ForeignKey, Integer, LargeBinary, MetaData, String, Text, create_engine,
                        event, func, select, text)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, sessionmaker

_LOCAL = Path(__file__).resolve().parent.parent / ".cache" / "elle.db"


def _url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        _LOCAL.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{_LOCAL.as_posix()}"
    # Supabase and Neon hand out postgres:// or postgresql:// URLs; use the psycopg 3 driver
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


URL = _url()
POSTGRES = URL.startswith("postgresql")
SCHEMA = "elle" if POSTGRES else None


class Base(DeclarativeBase):
    metadata = MetaData(schema=SCHEMA)


def _id() -> str:
    return uuid.uuid4().hex


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Document(Base):
    __tablename__ = "documents"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    title: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    versions: Mapped[list["Version"]] = relationship(back_populates="document", cascade="all, delete-orphan",
                                                     passive_deletes=True, order_by="Version.number")


class Version(Base):
    __tablename__ = "versions"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    number: Mapped[int] = mapped_column(Integer)
    filename: Mapped[str] = mapped_column(String(300))
    text: Mapped[str] = mapped_column(Text)
    file: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)  # PDFs only, for the page view
    size: Mapped[int] = mapped_column(Integer, default=0)                    # bytes stored (text + file)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    document: Mapped[Document] = relationship(back_populates="versions")


class Comparison(Base):
    __tablename__ = "comparisons"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), index=True)
    v1_id: Mapped[str] = mapped_column(ForeignKey("versions.id", ondelete="CASCADE"))
    v2_id: Mapped[str] = mapped_column(ForeignKey("versions.id", ondelete="CASCADE"))
    stats: Mapped[dict] = mapped_column(JSON)
    result: Mapped[dict] = mapped_column(JSON)  # the API response, without the two document texts
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)


engine = create_engine(URL, pool_pre_ping=True, pool_size=3 if POSTGRES else 5, max_overflow=2,
                       **({"connect_args": {"check_same_thread": False}} if not POSTGRES else {}))
if not POSTGRES:
    @event.listens_for(engine, "connect")
    def _fk_on(conn, _):  # SQLite ignores foreign keys (and so ON DELETE CASCADE) unless asked
        conn.execute("PRAGMA foreign_keys=ON")

SessionLocal = sessionmaker(engine, expire_on_commit=False)


def init() -> None:
    if POSTGRES:
        with engine.begin() as conn:
            conn.execute(text(f"CREATE SCHEMA IF NOT EXISTS {SCHEMA}"))
    Base.metadata.create_all(engine)
    if POSTGRES:
        with engine.begin() as conn:
            for t in Base.metadata.sorted_tables:
                conn.execute(text(f"ALTER TABLE {SCHEMA}.{t.name} ENABLE ROW LEVEL SECURITY"))


def used_bytes(db: Session, user_id: str) -> int:
    return db.scalar(select(func.coalesce(func.sum(Version.size), 0)).where(Version.user_id == user_id)) or 0


def delete_user_data(db: Session, user_id: str) -> None:
    for model in (Comparison, Version, Document):
        db.query(model).filter(model.user_id == user_id).delete(synchronize_session=False)
