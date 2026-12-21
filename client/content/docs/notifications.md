# Notifications

The notification inbox shows events addressed to your account. A read marker changes your view of the inbox without changing the related issue.

## Manage delivery

Open **Notification Center** in a live workspace. Follow the relevant item, check the linked record and mark the notification read. Use **Notification preferences** to choose which events appear. Issue status changes can notify the reporter and current assignee.

## Enable email

Email delivery requires operator configuration and recipient opt-in. Set `AXIOS_NOTIFICATION_EMAIL_ENABLED` to `1` for the delivery worker. Provide `AXIOS_SMTP_HOST` and `AXIOS_SMTP_FROM`, plus the port and credentials required by your SMTP server. The worker uses SMTP over TLS and defaults to port 465.

If in-app notifications arrive but email does not, check recipient preferences, worker configuration and [delivery job outcomes](/docs/events). Changing a preference cannot repair an unavailable mail server.
