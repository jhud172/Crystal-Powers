#!/usr/bin/env python3
"""Loopback-only synthetic form and SMTP sink for EnquiryTrace staging."""
import argparse
import email
import json
import os
import re
import socketserver
import threading
import uuid
from email import policy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ADDRESS = re.compile(r"[a-z0-9][a-z0-9._+-]{0,63}@example\.test", re.I)
FIXTURE = re.compile(r"[a-z0-9][a-z0-9-]{0,47}")
UUID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")


def fixture_handler(directory):
    class Fixture(BaseHTTPRequestHandler):
        def state(self, suffix):
            name, sep, path = self.path.removeprefix("/").partition("/")
            if not sep or path != suffix or not FIXTURE.fullmatch(name):
                return {}
            try:
                with (directory / (name + ".json")).open(encoding="utf-8") as file:
                    return json.load(file)
            except (OSError, ValueError):
                return {}

        def respond(self, status, header=None, value=None):
            self.send_response(status)
            if header:
                self.send_header(header, value)
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_GET(self):
            state = self.state(".well-known/enquirytrace")
            challenge = state.get("challenge", "")
            if isinstance(challenge, str) and UUID.fullmatch(challenge):
                self.respond(204, "EnquiryTrace-Challenge", challenge)
            else:
                self.respond(404)

        def do_POST(self):
            state = self.state("form-test")
            if not state:
                return self.respond(404)
            if (self.headers.get("EnquiryTrace-Test") != "synthetic"
                    or self.headers.get("Content-Type") != "application/x-www-form-urlencoded"
                    or self.headers.get("Content-Length") != "44"):
                return self.respond(400)
            self.connection.settimeout(2)
            body = self.rfile.read(44).decode("ascii", errors="replace")
            nonce = body.removeprefix("test_id=")
            if not body.startswith("test_id=") or not UUID.fullmatch(nonce):
                return self.respond(400)
            if state.get("delivery") is not True:
                return self.respond(503)
            self.respond(204, "EnquiryTrace-Receipt", nonce)

        def log_message(self, *args):
            pass

    return Fixture


def smtp_handler(directory):
    class Sink(socketserver.StreamRequestHandler):
        def reply(self, message):
            self.wfile.write(message + b"\r\n")

        def handle(self):
            self.connection.settimeout(4)
            sender = False
            recipient = None
            self.reply(b"220 loopback fixture SMTP")
            for _ in range(32):
                line = self.rfile.readline(4097)
                if not line or len(line) > 4096:
                    return
                command = line.decode("ascii", errors="replace").strip()
                upper = command.upper()
                if upper.startswith(("EHLO ", "HELO ")):
                    self.reply(b"250 loopback")
                elif upper == "MAIL FROM:<ENQUIRYTRACE@EXAMPLE.TEST>":
                    sender = True
                    recipient = None
                    self.reply(b"250 Sender accepted")
                elif sender and upper.startswith("RCPT TO:<") and command.endswith(">") and ADDRESS.fullmatch(command[9:-1]):
                    recipient = command[9:-1].lower()
                    self.reply(b"250 Recipient accepted")
                elif upper == "DATA" and recipient:
                    self.reply(b"354 Finish with a dot on its own line")
                    self.capture(recipient)
                    sender = False
                    recipient = None
                elif upper == "QUIT":
                    self.reply(b"221 Closing")
                    return
                else:
                    self.reply(b"550 Synthetic fixture envelope required")

        def capture(self, recipient):
            payload = bytearray()
            while len(payload) < 16384:
                line = self.rfile.readline(4097)
                if line == b".\r\n":
                    msg = email.message_from_bytes(payload, policy=policy.default)
                    if msg.get("To", "").lower() != recipient or msg.is_multipart():
                        self.reply(b"550 Unexpected message format")
                        return
                    with (directory / (str(uuid.uuid4()) + ".eml")).open("xb") as file:
                        file.write(payload)
                    self.reply(b"250 Captured locally")
                    return
                if not line or len(line) > 4096:
                    break
                payload.extend(line[1:] if line.startswith(b"..") else line)
            self.reply(b"552 Fixture message too large")

    return Sink


class ThreadedSink(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fixture-port", type=int, required=True)
    parser.add_argument("--smtp-port", type=int, required=True)
    parser.add_argument("--directory", type=Path, required=True)
    args = parser.parse_args()
    os.umask(0o077)
    args.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    mailbox = args.directory / "mail"
    mailbox.mkdir(mode=0o700, exist_ok=True)
    with ThreadedSink(("127.0.0.1", args.smtp_port), smtp_handler(mailbox)) as smtp:
        thread = threading.Thread(target=smtp.serve_forever, daemon=True)
        thread.start()
        with ThreadingHTTPServer(("127.0.0.1", args.fixture_port), fixture_handler(args.directory)) as fixture:
            fixture.serve_forever()


if __name__ == "__main__":
    main()
