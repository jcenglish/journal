require "test_helper"

class ErrorTracking::ScrubberTest < ActiveSupport::TestCase
  MARKER = "PLAINTEXT-MARKER-123"
  UUID = "3f2b8c1e-9a4d-4e7b-8c55-0d1f2a3b4c5d"

  def build_event(path: "/api/journals/7/entries/42", body: { entry: { title: MARKER } }.to_json, query: nil)
    configuration = Sentry::Configuration.new
    configuration.data_collection.http_bodies = nil
    configuration.data_collection.url_query_params = true
    event = Sentry::Event.new(configuration: configuration)
    event.rack_env = Rack::MockRequest.env_for(
      "http://localhost#{path}#{query && "?#{query}"}",
      method: "POST",
      input: body,
      "CONTENT_TYPE" => "application/json",
      "HTTP_COOKIE" => "_journal_session=#{MARKER}",
      "HTTP_AUTHORIZATION" => "Bearer #{MARKER}",
      "HTTP_USER_AGENT" => "test-agent",
      "HTTP_X_FORWARDED_FOR" => "203.0.113.9"
    )
    event
  end

  def scrub(event)
    ErrorTracking::Scrubber.call(event)
  end

  test "removes the request body and cookies" do
    event = build_event
    assert_includes event.request.data.to_s, "[FILTERED]".then { MARKER }, "precondition: SDK would send the body"

    scrubbed = scrub(event)

    assert_nil scrubbed.request.data
    assert_nil scrubbed.request.cookies
    assert_not_includes scrubbed.to_h.to_json, MARKER
  end

  test "keeps only allowlisted headers" do
    headers = scrub(build_event).request.headers

    assert_equal "test-agent", headers["User-Agent"]
    assert_equal "application/json", headers["Content-Type"]
    assert_not_includes headers.keys, "Authorization"
    assert_not_includes headers.keys, "Cookie"
    assert_not_includes headers.keys, "X-Forwarded-For"
  end

  test "clears rack env, user, extra and breadcrumbs" do
    event = build_event
    event.user = { id: 1, email: "a@example.com" }
    event.extra = { note: MARKER }
    event.breadcrumbs = Sentry::BreadcrumbBuffer.new(10).tap { |buffer| buffer.record(Sentry::Breadcrumb.new(message: MARKER)) }

    scrubbed = scrub(event)

    assert_equal({}, scrubbed.request.env)
    assert_equal({}, scrubbed.user)
    assert_equal({}, scrubbed.extra)
    assert_nil scrubbed.breadcrumbs
  end

  test "normalizes numeric and UUID ids in the url and transaction name" do
    event = build_event(path: "/api/journals/7/entries/#{UUID}")
    event.transaction = "/api/journals/7/entries/42"

    scrubbed = scrub(event)

    assert_equal "http://localhost/api/journals/:id/entries/:id", scrubbed.request.url
    assert_equal "/api/journals/:id/entries/:id", scrubbed.transaction
  end

  test "leaves non-id segments and controller-style transaction names alone" do
    event = build_event(path: "/api/journals/2024-notes")
    event.transaction = "EntriesController#show"

    scrubbed = scrub(event)

    assert_equal "http://localhost/api/journals/2024-notes", scrubbed.request.url
    assert_equal "EntriesController#show", scrubbed.transaction
  end

  test "filters the query string with the same list as the Rails logs" do
    scrubbed = scrub(build_event(query: "page=2&entry[title]=#{MARKER}&token=abc"))

    assert_equal({ "page" => "2", "entry" => { "title" => "[FILTERED]" }, "token" => "[FILTERED]" },
                 scrubbed.request.query_string)
  end

  test "filters encrypted fields inside contexts" do
    event = build_event
    event.contexts = { app: { entry: { content: MARKER } } }

    assert_equal "[FILTERED]", scrub(event).contexts.dig(:app, :entry, :content)
  end

  test "removes exception messages, which can quote row values" do
    event = Sentry::ErrorEvent.new(configuration: Sentry::Configuration.new)
    event.add_exception_interface(ActiveRecord::RecordNotUnique.new("DETAIL: Key (email)=(#{MARKER}) already exists."), mechanism: Sentry::Mechanism.new)
    event.message = MARKER

    scrubbed = scrub(event)

    assert_equal [ "[message removed]" ], scrubbed.exception.values.map(&:value)
    assert_not_includes scrubbed.to_h.to_json, MARKER
  end

  test "filters encrypted field names under flat keys" do
    event = build_event(query: "title=#{MARKER}")
    event.contexts = { app: { content: MARKER } }

    scrubbed = scrub(event)

    assert_equal "[FILTERED]", scrubbed.request.query_string["title"]
    assert_equal "[FILTERED]", scrubbed.contexts.dig(:app, :content)
  end

  test "handles an event with no request" do
    event = Sentry::Event.new(configuration: Sentry::Configuration.new)

    assert_nothing_raised { scrub(event) }
  end
end
