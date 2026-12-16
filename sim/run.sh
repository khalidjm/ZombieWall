#!/bin/sh
# Random stress test (expect "errors 0"), then a balance check: a greedy bot plays the game core headless. Usage: sim/run.sh [cities [gun]] (gun: the bot also aims the wall gun, perfectly)
cd "$(dirname "$0")"
echo "const MAXC=${1:-10}, GUNNER=${2:+1}+0;" > /tmp/zombiewall-cfg.js
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
$JSC ../js/core.js fuzz.js
$JSC /tmp/zombiewall-cfg.js ../js/core.js bot.js
