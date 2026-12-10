terraform {
  required_providers {
    betterstack = {
      source  = "BetterStackHQ/betterstack"
      version = "~> 1.4.0"
    }
  }
}

variable "meet_slug" {
  description = "Optional profile for the read-only availability check. Defaults to the public Meet link."
  type        = string
  default     = null
  validation {
    condition     = var.meet_slug == null || can(regex("^[a-z0-9][a-z0-9-]*$", var.meet_slug))
    error_message = "Use an enabled booking slug."
  }
}

variable "public_meet_slug" {
  description = "Existing guest link to probe read-only, independently of the test calendar"
  type        = string
  default     = "tyler"
  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]*$", var.public_meet_slug))
    error_message = "Use a booking slug."
  }
}

variable "monitor_pricing" {
  description = "Add a separate pricing page check when a monitor slot is available."
  type        = bool
  default     = false
}

variable "publish_heartbeats" {
  description = "Display background jobs after the workers and daily booking test send live samples."
  type        = bool
  default     = false
}

variable "status_subdomain" {
  type    = string
  default = "compass-calendar"
}

variable "publish_status" {
  type    = bool
  default = false
}

locals {
  www = "https://www.compasscalendar.com"
  pages = {
    Calendar       = ["${local.www}/week", "src=\"/index.js\""]
    Homepage       = ["${local.www}/", "id=\"open-calendar\""]
    Meet           = ["https://compasscalendar.com/meet/${var.public_meet_slug}", "src=\"/meet/index.js\""]
    "Meet profile" = ["${local.www}/api/booking/pages/${coalesce(var.meet_slug, var.public_meet_slug)}", "\"enabled\":true"]
    API            = ["${local.www}/api/health", "\"status\":\"ok\""]
    "Sign-in"      = ["${local.www}/api/emailpassword/email/exists?email=compass-uptime%40example.invalid", "\"exists\":false"]
    Pricing        = ["${local.www}/pricing", "Pricing"]
    Documentation  = ["https://docs.compasscalendar.com/docs", "Compass"]
  }
  callbacks = {
    "Calendar sync" = "${local.www}/sync/notifications/google"
    Billing         = "${local.www}/api/billing/webhook/stripe"
  }
  jobs = {
    "Booking processing" = 300
    "Email delivery"     = 300
    "Sync processing"    = 300
    "Booking journey"    = 86400
  }
}

resource "betterstack_monitor" "page" {
  for_each           = { for name, page in local.pages : name => page if name != "Pricing" || var.monitor_pricing }
  pronounceable_name = "Compass / ${each.key}"
  monitor_type       = "keyword"
  url                = each.value[0]
  required_keyword   = each.value[1]
  check_frequency    = 180
  follow_redirects   = true
}

resource "betterstack_monitor" "callback" {
  for_each              = local.callbacks
  pronounceable_name    = "Compass / ${each.key}"
  url                   = each.value
  http_method           = "post"
  monitor_type          = "expected_status_code"
  expected_status_codes = [400]
  check_frequency       = 180
}

resource "betterstack_heartbeat" "job" {
  for_each = local.jobs
  name     = "Compass / ${each.key}"
  period   = each.value
  grace    = each.value == 86400 ? 7200 : 300
}

resource "betterstack_status_page" "compass" {
  company_name = "Compass Calendar"
  company_url  = local.www
  subdomain    = var.status_subdomain
  timezone     = "America/Denver"
  published    = var.publish_status
  automatic_reports = true
  treat_not_monitored_as_operational = false
  sections = [{
    name = "Compass services"
    resources = concat(
      [for name, monitor in merge(betterstack_monitor.page, betterstack_monitor.callback) : {
        public_name = name, resource_type = "Monitor", resource_id = monitor.id, widget_type = "history"
      }],
      [for name, job in betterstack_heartbeat.job : {
        public_name = name, resource_type = "Heartbeat", resource_id = job.id, widget_type = "history"
      } if var.publish_heartbeats]
    )
  }]
}

output "recovery_monitor_ids" {
  value = { UPTIME_MEET_MONITOR_ID = betterstack_monitor.page["Meet"].id, UPTIME_WEB_MONITOR_ID = betterstack_monitor.page["Calendar"].id }
}
