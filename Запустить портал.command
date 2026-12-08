#!/bin/zsh
cd -- "${0:A:h}/dist" || exit 1
echo "Портал доступен по адресу http://127.0.0.1:4173"
echo "Чтобы остановить сервер, нажмите Ctrl+C."
exec python3 ../server.py
