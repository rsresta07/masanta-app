# Shortcuts for the phone app. Ctrl+C stops.
.DEFAULT_GOAL := help
.PHONY: help install dev fresh check apk

help: ## Show this list
	@awk -F':.*## ' '/^[a-z]+:.*## /{printf "  make %-9s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install packages (first time, or after they change)
	npm install

dev: ## Start the app for Expo Go on your phone (light on the laptop)
	npm run phone

fresh: ## Same as dev, but clears saved work first. For when something acts strange
	npm run phone -- --clear

check: ## Types, lint and tests, to prove a change is fine
	nice -n 10 npm run typecheck
	nice -n 10 npm run lint
	nice -n 10 npm test

apk: ## Build the app to install on the phone (HEAVY, takes a while)
	npm run apk
