# LOGIN Authentication Architecture

A visual and interactive demonstration of a modern authentication flow using **FastAPI, SQLite, HTML, CSS and JavaScript**.

The project demonstrates how a login request travels through the authentication architecture:

```text
Client
   ↓
Authentication API
   ↓
Database
   ↓
Password Verification
   ↓
Access Token Generation
   ↓
Client Receives Token
   ↓
Protected API Request
   ↓
Access Granted