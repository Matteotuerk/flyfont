#!/bin/bash
# Testdatei bündeln und ausführen: test/run.sh test/x.mjs args
cd /tmp/ff; out=/tmp/ff/test/.out-$(basename $1).cjs
npx esbuild "$1" --bundle --platform=node --format=cjs --outfile=$out --log-level=error --external:puppeteer-core --external:paper && shift && node $out "$@"
