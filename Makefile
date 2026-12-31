.PHONY: build test e2e lint shell web web-down vice clean docker-build

docker-build:
	docker compose build build test

build:
	docker compose run --rm build

test:
	docker compose run --rm test

e2e:
	docker compose run --rm test pytest -v tests/test_e2e_6502.py

lint:
	docker compose run --rm lint

shell:
	docker compose --profile tools run --rm shell

web:
	docker compose --profile web up --build web

web-down:
	docker compose --profile web down

vice:
	docker compose --profile vice up --build vice

clean:
	rm -rf dist/*.prg dist/*.crt dist/*.d64 dist/*.asm dist/*.s
