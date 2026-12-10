module ErrorTracking
  module Scrubber
    ALLOWED_HEADERS = %w[User-Agent Content-Type Accept Host X-Request-Id].freeze
    REDACTED_MESSAGE = "[message removed]"
    ENCRYPTED_NAMES = %i[content title mood health].freeze
    ID_SEGMENT = %r{(?<=/)(?:\d+|\h{8}-\h{4}-\h{4}-\h{4}-\h{12})(?=/|\z)}

    def self.call(event, _hint = nil)
      scrub_request(event.request) if event.request
      redact_messages(event)
      event.user = {}
      event.extra = {}
      event.breadcrumbs = nil
      event.contexts = parameter_filter.filter(event.contexts) if event.contexts
      event.transaction = normalize_ids(event.transaction) if event.transaction
      event
    end

    # Postgres errors quote row values (emails, ciphertext) in their messages.
    def self.redact_messages(event)
      event.message = nil if event.respond_to?(:message=)
      return unless event.respond_to?(:exception)

      event.exception&.values&.each { |exception| exception.value = REDACTED_MESSAGE }
    end

    def self.normalize_ids(path)
      path.gsub(ID_SEGMENT, ":id")
    end

    def self.scrub_request(request)
      request.data = nil
      request.cookies = nil
      request.env = {}
      request.headers = request.headers.to_h.select { |name, _| ALLOWED_HEADERS.include?(name) }
      request.url = normalize_ids(request.url) if request.url
      request.query_string = filter_query_string(request.query_string)
    end

    def self.filter_query_string(query_string)
      return nil if query_string.blank?

      params = query_string.is_a?(Hash) ? query_string : Rack::Utils.parse_nested_query(query_string)
      parameter_filter.filter(params)
    end

    def self.parameter_filter
      ActiveSupport::ParameterFilter.new(Rails.application.config.filter_parameters + ENCRYPTED_NAMES)
    end
  end
end
