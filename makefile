HOST := 127.0.0.1
PORT := 8000
URL  := http://$(HOST):$(PORT)/

.PHONY: test serve open

define TEST_SCRIPT
import sys
import subprocess
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

host = sys.argv[1]
port = int(sys.argv[2])
url = f"http://{host}:{port}/"

with ThreadingHTTPServer((host, port), SimpleHTTPRequestHandler) as server:
    print(f"Serving at {url}", flush=True)
    try:
        subprocess.run(["open", url], check=True)
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
endef

export TEST_SCRIPT

test:
	@python3 -c "$$TEST_SCRIPT" $(HOST) $(PORT)

serve:
	@python3 -m http.server $(PORT) --bind $(HOST)

open:
	@open $(URL)

