# AI_PROJECT_DOCUMENTATION_ARCHITECTURE.md

## Purpose

This document defines how project documentation is organized for AI-assisted software development.

The goal is to provide enough information for coding agents to make correct architectural decisions while avoiding unnecessary context consumption.

This structure allows:

* Multiple coding agents to work independently
* Strong architectural consistency
* Easier project maintenance
* Better use of context windows
* Reduced duplication of implementation logic

---

# Documentation Hierarchy

Documents are organized into four layers.

## Layer 1: Global Context

Read by every coding agent.

Examples:

* 00_PROJECT_SUMMARY.md
* 01_ARCHITECTURE.md
* 99_AGENT_RULES.md

These documents should remain concise and stable.

---

## Layer 2: Development Phase

Read by every coding agent.

Examples:

* PHASE_1_MVP.md
* PHASE_2_EXPANSION.md
* PHASE_3_ADVANCED_FEATURES.md

Purpose:

* Define project scope
* Prevent premature feature implementation
* Establish current priorities

---

## Layer 3: Feature Specifications

Read only by agents implementing specific features.

Examples:

* BILLING.md
* AUTH.md
* WIDGETS.md
* ANALYTICS.md

Purpose:

* Define detailed requirements
* Reduce unnecessary context usage

---

## Layer 4: Implementation

Source code.

Agents should derive implementation details from the documentation hierarchy rather than introducing new architecture.

---

# Agent Workflow

Every coding agent should read:

1. 00_PROJECT_SUMMARY.md
2. 01_ARCHITECTURE.md
3. Current PHASE document
4. 99_AGENT_RULES.md

Then read any feature-specific documents required for the task.

Agents should treat the assigned feature document as their ownership boundary, not as their only context. If implementation touches shared UI, routing, permissions, API contracts, database schema, billing state, runtime rendering, email, security, or tests, the agent must read the related feature documents before changing code.

If two documents appear to conflict, agents must stop and report the conflict instead of choosing one silently.

---

# Design Principles

## Summary Documents Stay Small

The project summary should be under 3 pages whenever possible.

It exists only to provide context.

---

## Architecture Documents Stay Stable

Architectural decisions should rarely change.

Frequent changes create conflicting implementations.

---

## Feature Documents Contain Details

Complex logic belongs in feature documents.

Examples:

* Billing workflows
* Permission systems
* Analytics calculations

---

## Phase Documents Control Scope

Features outside the current phase should not be implemented.

---

# Benefits

This structure:

* Scales to large projects
* Supports parallel AI development
* Improves implementation consistency
* Reduces context window usage
* Simplifies onboarding for humans and AI agents
