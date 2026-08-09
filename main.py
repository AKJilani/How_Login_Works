from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel

import sqlite3
import hashlib
import secrets
import os
import time


app = FastAPI(
    title="LOGIN Authentication Architecture",
    version="1.0.0"
)


BASE_DIR = os.path.dirname(
    os.path.abspath(__file__)
)

STATIC_DIR = os.path.join(
    BASE_DIR,
    "static"
)

TEMPLATE_DIR = os.path.join(
    BASE_DIR,
    "templates"
)

DB_PATH = os.path.join(
    BASE_DIR,
    "database.db"
)


app.mount(
    "/static",
    StaticFiles(directory=STATIC_DIR),
    name="static"
)

templates = Jinja2Templates(
    directory=TEMPLATE_DIR
)


def get_db():

    conn = sqlite3.connect(
        DB_PATH
    )

    conn.row_factory = sqlite3.Row

    return conn


def hash_password(
    password: str
) -> str:

    return hashlib.sha256(
        password.encode("utf-8")
    ).hexdigest()


def init_db():

    conn = get_db()

    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            username TEXT UNIQUE NOT NULL,

            password_hash TEXT NOT NULL,

            full_name TEXT NOT NULL,

            is_active INTEGER DEFAULT 1

        )
        """
    )

    existing = conn.execute(
        """
        SELECT id
        FROM users
        WHERE username = ?
        """,
        ("admin",)
    ).fetchone()


    if not existing:

        conn.execute(
            """
            INSERT INTO users
            (
                username,
                password_hash,
                full_name,
                is_active
            )
            VALUES (?, ?, ?, ?)
            """,
            (
                "admin",
                hash_password("123456"),
                "System Administrator",
                1
            )
        )


    conn.commit()

    conn.close()

init_db()


class LoginRequest(BaseModel):

    username: str
    password: str


@app.get(
    "/",
    response_class=HTMLResponse
)
async def home(
    request: Request
):

    return templates.TemplateResponse(
        request=request,
        name="index.html",
        context={}
    )


@app.post(
    "/api/auth/login"
)
async def login(
    data: LoginRequest
):

    start = time.perf_counter()

    try:

        conn = get_db()


        user = conn.execute(
            """
            SELECT
                id,
                username,
                password_hash,
                full_name,
                is_active

            FROM users

            WHERE username = ?
            """,
            (
                data.username,
            )
        ).fetchone()


        conn.close()

        if not user:

            elapsed = round(
                (
                    time.perf_counter()
                    - start
                ) * 1000,
                2
            )

            return {
                "success": False,

                "stage": "database",

                "message":
                    "USER_NOT_FOUND",

                "detail":
                    "No matching user was found in the database.",

                "processing_time":
                    elapsed
            }

        if user["is_active"] != 1:

            elapsed = round(
                (
                    time.perf_counter()
                    - start
                ) * 1000,
                2
            )

            return {
                "success": False,

                "stage": "database",

                "message":
                    "ACCOUNT_INACTIVE",

                "detail":
                    "The user account is currently inactive.",

                "processing_time":
                    elapsed
            }


        supplied_hash = hash_password(
            data.password
        )


        if supplied_hash != user["password_hash"]:

            elapsed = round(
                (
                    time.perf_counter()
                    - start
                ) * 1000,
                2
            )

            return {
                "success": False,

                "stage":
                    "authentication",

                "message":
                    "INVALID_CREDENTIALS",

                "detail":
                    "Username or password verification failed.",

                "processing_time":
                    elapsed
            }


        token = secrets.token_urlsafe(
            48
        )


        elapsed = round(
            (
                time.perf_counter()
                - start
            ) * 1000,
            2
        )

        return {

            "success": True,

            "stage":
                "complete",

            "message":
                "AUTHENTICATION_SUCCESSFUL",

            "detail":
                "User authenticated successfully.",

            "processing_time":
                elapsed,

            "token":
                token,

            "user": {

                "id":
                    user["id"],

                "username":
                    user["username"],

                "full_name":
                    user["full_name"]

            }

        }


    except Exception as e:

        return {

            "success": False,

            "stage":
                "server",

            "message":
                "SERVER_ERROR",

            "detail":
                str(e)

        }