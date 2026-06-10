# 02_AUTH_AND_PERMISSIONS.md

# Authentication

Supported:

* Email/password
* Google SSO

Required:

* Email verification

---

# Roles

## Viewer

Can:

* View widget data
* View analytics

Cannot:

* Modify anything

---

## Announcement Manager

Can:

* Create announcements
* Edit announcements
* Delete announcements

Cannot:

* Modify widget configuration

---

## Editor

Can:

* Modify widget configuration
* Modify announcements

Cannot:

* Manage billing
* Transfer ownership

---

## Owner

Can:

* Perform all actions
* Manage billing
* Manage collaborators
* Transfer ownership

---

# Ownership Rules

Each widget has exactly one Owner.

Assigning Owner role transfers ownership.

Confirmation required.

Previous Owner becomes Editor.

---

# Collaboration Limits

Free:

* 1 collaborator

Standard:

* 5 collaborators

Premium:

* Unlimited collaborators

Owner does not count toward collaborator limits.

---

# Sharing

Permissions may be assigned through invitation.

Invitation accepted before permissions become active.

---

# Audit Log

Record:

* Collaborator added
* Collaborator removed
* Ownership transferred
* Role changed
* Widget shared

Audit logs are immutable.
