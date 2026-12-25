ROOT := $(abspath $(dir $(lastword $(MAKEFILE_LIST))))

.PHONY: up down status seed logs

up:
	$(ROOT)/scripts/up.sh

down:
	$(ROOT)/scripts/down.sh

status:
	$(ROOT)/scripts/status.sh

seed:
	docker compose -f $(ROOT)/docker-compose.yml --project-directory $(ROOT) run --rm minio-seed

logs:
	docker compose -f $(ROOT)/docker-compose.yml --project-directory $(ROOT) logs -f
