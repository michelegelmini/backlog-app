"""Finta Apple TV (protocollo Companion) per provare native/App/AppleTV senza la TV vera.
Usa il lato server di pyatv. Codice di abbinamento: 1111.
  python3 -m venv /tmp/atvenv && /tmp/atvenv/bin/pip install pyatv "srptools<2"
  /tmp/atvenv/bin/python tools/atv/fake.py 49999
"""
import asyncio
import sys

from pyatv.protocols.companion.connection import FrameType
from pyatv.protocols.companion.server_auth import CompanionServerAuth
from pyatv.support import chacha20, opack

AUTH = [FrameType.PS_Start, FrameType.PS_Next, FrameType.PV_Start, FrameType.PV_Next]


class Fake(CompanionServerAuth, asyncio.Protocol):
    def __init__(self):
        super().__init__("Living Room")
        self.buf = b""
        self.chacha = None
        self.transport = None

    def connection_made(self, transport):
        self.transport = transport
        print("connected", flush=True)

    def send_to_client(self, frame_type, data):
        payload = opack.pack(data)
        n = len(payload) + (16 if self.chacha else 0)
        header = bytes([frame_type.value]) + n.to_bytes(3, "big")
        if self.chacha:
            payload = self.chacha.encrypt(payload, aad=header)
        self.transport.write(header + payload)

    def enable_encryption(self, output_key, input_key):
        self.chacha = chacha20.Chacha20Cipher(output_key, input_key, nonce_length=12)
        print("encrypted channel ok", flush=True)

    def has_paired(self):
        print("PAIRED", flush=True)

    def data_received(self, data):
        self.buf += data
        while len(self.buf) >= 4:
            n = int.from_bytes(self.buf[1:4], "big")
            if len(self.buf) < 4 + n:
                return
            header, payload, self.buf = self.buf[:4], self.buf[4:4 + n], self.buf[4 + n:]
            ft = FrameType(header[0])
            if self.chacha and payload:
                payload = self.chacha.decrypt(payload, aad=header)
            msg, _ = opack.unpack(payload)
            if ft in AUTH:
                print("auth frame", ft.name, flush=True)
                self.handle_auth_frame(ft, msg)
            else:
                print("COMMAND", msg.get("_i"), msg.get("_c"), flush=True)
                self.send_to_client(FrameType.E_OPACK, {"_t": 3, "_x": msg.get("_x"), "_c": {}})


async def main(port):
    srv = await asyncio.get_running_loop().create_server(Fake, "127.0.0.1", port)
    print("fake Apple TV on", port, "code 1111", flush=True)
    async with srv:
        await srv.serve_forever()

asyncio.run(main(int(sys.argv[1]) if len(sys.argv) > 1 else 49999))
