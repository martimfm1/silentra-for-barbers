# Enterprise team RBAC — legacy membership compatibility

## Authorization rules

- Enterprise members use `enterprise_member_scopes`, role permissions and explicit permission overrides.
- Legacy team members without an Enterprise scope are still supported for ordinary module access only when they have an active `location_members` assignment in the same organization.
- Legacy module permissions continue to come from `barbershop_member_permissions` / `staff_permissions`; location access is intersected with the member's active location assignments.
- A member with no Enterprise scope and no active location assignment is denied. The fallback never grants organization-wide access.
- Team-management RPCs remain stricter: non-owner callers without an Enterprise member scope are rejected with SQLSTATE `42501`.

## Legacy invitation behavior

The legacy code/link/QR invitation RPC has no location selector. New joins therefore receive only the organization's active default location. Other locations must be assigned explicitly by an authorized owner or Enterprise administrator.

This keeps older invitation links functional without giving newly invited members implicit access to every location.

## Verification

The isolated E2E suite covers:

- legacy link and QR invitation acceptance;
- assignment to the default location only;
- ordinary POS/inventory access through legacy permission grants;
- denial when module permissions are absent;
- no direct authenticated inventory writes;
- Enterprise team RPC denial for callers without a member scope.
