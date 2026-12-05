# Errors go to Bugsink through the Sentry SDK. Every event passes through
# ErrorTracking::Scrubber first: this is a zero-knowledge app, so nothing a user
# typed may leave the server (see CLAUDE.md's Security & encryption).
if ENV["SENTRY_DSN"].present? && !Rails.env.test?
  Sentry.init do |config|
    config.dsn = ENV["SENTRY_DSN"]
    config.send_default_pii = false
    config.before_send = ->(event, hint) { ErrorTracking::Scrubber.call(event, hint) }
  end
end
