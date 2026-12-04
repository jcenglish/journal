require "test_helper"

class SentryInitializerTest < ActiveSupport::TestCase
  INITIALIZER = Rails.root.join("config/initializers/sentry.rb")
  DSN = "http://publickey@localhost:8000/1"

  teardown { Sentry.close if Sentry.initialized? }

  def load_initializer(dsn:, env:)
    original_dsn = ENV["SENTRY_DSN"]
    original_env = Rails.env
    ENV["SENTRY_DSN"] = dsn
    Rails.env = env
    load INITIALIZER
  ensure
    ENV["SENTRY_DSN"] = original_dsn
    Rails.env = original_env
  end

  test "is not initialized in the test environment" do
    assert_not Sentry.initialized?
  end

  test "stays uninitialized in the test environment even when a DSN is set" do
    load_initializer(dsn: DSN, env: "test")

    assert_not Sentry.initialized?
  end

  test "stays uninitialized when SENTRY_DSN is unset" do
    load_initializer(dsn: nil, env: "development")

    assert_not Sentry.initialized?
  end

  test "initializes outside the test environment when SENTRY_DSN is set" do
    load_initializer(dsn: DSN, env: "development")

    assert Sentry.initialized?
    assert_not Sentry.configuration.send_default_pii
  end

  test "wires the scrubber into before_send" do
    load_initializer(dsn: DSN, env: "development")
    event = Sentry::Event.new(configuration: Sentry.configuration)
    event.user = { id: 1 }

    assert_equal({}, Sentry.configuration.before_send.call(event, {}).user)
  end
end
