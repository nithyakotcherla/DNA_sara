"""
cursor.py — WebSocket /ws/cursor: moves the REAL OS mouse cursor from
browser-side hand-gesture tracking (al_project/frontend.html's POINTER mode,
InteractionLayer.updatePointer -> CursorBridge).

A web page has no API to move the OS cursor itself (deliberately, for
security - any site could otherwise hijack your mouse). The browser only
ever computes the gesture's target position (as a [0,1] fraction of the
screen, mirrored/margin-remapped from the raw hand landmark) and streams it
here over a WebSocket; this local backend process is what actually calls
into the OS to move the cursor and click, via pynput.
"""
import ctypes

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pynput.mouse import Button, Controller

router = APIRouter()
_mouse = Controller()


def _screen_size():
    # Windows-only (GetSystemMetrics) - matches this project's target OS.
    # Queried once per connection, not per message: real screens don't
    # resize mid-session, and GetSystemMetrics is a live syscall.
    user32 = ctypes.windll.user32
    return user32.GetSystemMetrics(0), user32.GetSystemMetrics(1)


@router.websocket("/ws/cursor")
async def cursor_ws(websocket: WebSocket):
    await websocket.accept()
    screen_w, screen_h = _screen_size()
    try:
        while True:
            msg = await websocket.receive_json()
            msg_type = msg.get("type")
            if msg_type == "move":
                x = min(1.0, max(0.0, float(msg.get("x", 0.5))))
                y = min(1.0, max(0.0, float(msg.get("y", 0.5))))
                _mouse.position = (x * screen_w, y * screen_h)
            elif msg_type == "click":
                _mouse.click(Button.left, 1)
    except WebSocketDisconnect:
        pass
