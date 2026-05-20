# Makefile for kidpen.space MVP
# Common development and deployment tasks

.PHONY: help setup dev build test lint type-check clean \
        db-up db-down db-migrate db-seed db-reset db-test \
        docker-up docker-down docker-logs \
        deploy-staging deploy-prod \
        setup-python setup-node

# ============================================
# Help
# ============================================
help:
	@echo "kidpen.space MVP - Makefile Commands"
	@echo ""
	@echo "Setup:"
	@echo "  make setup          - Full environment setup (install deps, start services)"
	@echo "  make setup-node      - Install Node.js dependencies"
	@echo "  make setup-python   - Install Python dependencies"
	@echo ""
	@echo "Development:"
	@echo "  make dev            - Start all development services"
	@echo "  make build          - Build all packages"
	@echo "  make test           - Run all tests"
	@echo "  make lint           - Run linters"
	@echo "  make type-check     - Run type checkers"
	@echo ""
	@echo "Database:"
	@echo "  make db-up          - Start PostgreSQL (Supabase local)"
	@echo "  make db-down        - Stop PostgreSQL"
	@echo "  make db-migrate     - Run database migrations"
	@echo "  make db-seed        - Seed database with test data"
	@echo "  make db-reset       - Reset database (drop + migrate + seed)"
	@echo "  make db-test        - Run RLS tests"
	@echo ""
	@echo "Docker:"
	@echo "  make docker-up      - Start all Docker services"
	@echo "  make docker-down    - Stop all Docker services"
	@echo "  make docker-logs    - Show Docker logs"
	@echo ""
	@echo "Clean:"
	@echo "  make clean          - Clean all build artifacts"
	@echo ""

# ============================================
# Setup
# ============================================
setup: setup-node setup-python
	@echo "✓ Setup complete"
	@echo "Next steps:"
	@echo "  1. cp .env.example .env"
	@echo "  2. Edit .env with your API keys"
	@echo "  3. make db-up"
	@echo "  4. make dev"

setup-node:
	@echo "Installing Node.js dependencies..."
	pnpm install

setup-python:
	@echo "Installing Python dependencies..."
	pip install uv
	uv sync --all-extras

# ============================================
# Development
# ============================================
dev:
	@echo "Starting development environment..."
	pnpm dev

build:
	@echo "Building all packages..."
	pnpm build

test:
	@echo "Running all tests..."
	pnpm test

lint:
	@echo "Running linters..."
	pnpm lint

type-check:
	@echo "Running type checkers..."
	pnpm type-check

# ============================================
# Database (Supabase CLI)
# ============================================
db-up:
	@echo "Starting local Supabase (PostgreSQL)..."
	npx supabase start

db-down:
	@echo "Stopping Supabase..."
	npx supabase stop

db-migrate:
	@echo "Running database migrations..."
	pnpm db:migrate

db-seed:
	@echo "Seeding database..."
	pnpm db:seed

db-reset:
	@echo "Resetting database..."
	pnpm db:reset

db-test:
	@echo "Running RLS tests..."
	pnpm db:test:rls

# ============================================
# Docker
# ============================================
docker-up:
	@echo "Starting Docker services..."
	docker compose up -d

docker-down:
	@echo "Stopping Docker services..."
	docker compose down

docker-logs:
	@echo "Docker logs:"
	docker compose logs -f

docker-build:
	@echo "Building Docker images..."
	docker compose build

# ============================================
# Deployment
# ============================================
deploy-staging:
	@echo "Deploying to staging..."
	@echo "Terraform apply -var-file=staging.tfvars"
	cd infra/terraform && terraform apply -var-file=staging.tfvars -auto-approve

deploy-prod:
	@echo "Deploying to production..."
	@echo "WARNING: This is production!"
	cd infra/terraform && terraform apply -var-file=production.tfvars -auto-approve

# ============================================
# Clean
# ============================================
clean:
	@echo "Cleaning build artifacts..."
	pnpm clean
	rm -rf node_modules .turbo
	rm -rf apps/*/node_modules
	rm -rf packages/*/node_modules
	rm -rf services/*/node_modules
	rm -rf services/*/.venv
	@echo "✓ Clean complete"

# ============================================
# Terraform
# ============================================
tf-init:
	@echo "Initializing Terraform..."
	cd infra/terraform && terraform init

tf-plan:
	@echo "Planning Terraform changes..."
	cd infra/terraform && terraform plan

tf-apply:
	@echo "Applying Terraform changes..."
	cd infra/terraform && terraform apply

tf-destroy:
	@echo "WARNING: Destroying all infrastructure!"
	cd infra/terraform && terraform destroy
