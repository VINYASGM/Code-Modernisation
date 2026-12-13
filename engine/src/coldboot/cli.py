"""Typer CLI entrypoint for serving the control plane and verifying receipts offline."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import typer
import uvicorn
from rich.console import Console

from .models import VerificationReceiptData
from .receipt import verify_signed_receipt

app = typer.Typer(help="ColdBoot Code Modernisation Control Plane CLI")
err_console = Console(stderr=True)


@app.command()
def serve(
    host: str = typer.Option("127.0.0.1", help="Bind host"),
    port: int = typer.Option(8000, help="Bind port"),
) -> None:
    """Start the FastAPI control-plane server."""
    err_console.print(
        f"[bold]Starting ColdBoot Python engine[/bold] on http://{host}:{port}"
    )
    uvicorn.run(
        "coldboot.api:create_app",
        factory=True,
        host=host,
        port=port,
        log_level="warning",
    )


@app.command("verify-receipt")
def verify_receipt_cmd(
    receipt_path: Path = typer.Argument(..., exists=True, readable=True),
) -> None:
    """Verify an Ed25519-signed verification receipt offline without SQLite."""
    parsed = VerificationReceiptData.model_validate_json(
        receipt_path.read_text(encoding="utf-8")
    )
    res = verify_signed_receipt(parsed)
    sys.stdout.write(json.dumps(res, indent=2) + "\n")
    if not res["valid"]:
        raise typer.Exit(code=1)


if __name__ == "__main__":
    app()
