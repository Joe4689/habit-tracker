"""Human error messages per field, shown inline in the UI."""

FIELD_MESSAGES: dict[str, str] = {
    "pomodoros": "Enter a whole number of pomodoros (0 or more).",
    "weight_kg": "Enter your weight in kg, e.g. 82.45.",
    "title": "Give the opportunity a short title.",
    "note": "Describe the opportunity.",
    "conditions": "List the conditions or requirements.",
    "link": "Enter a full link starting with https://.",
    "deadline": "Pick a deadline from today onward.",
    "entry_date": "Check-ins can only be made for today.",
    "start_date": "The start date cannot be in the future.",
    "status": "Pick a status: Open, Applied, Done or Dropped.",
    "reminder_time": "Enter a time like 20:00.",
    "alarm_time": "Enter a time like 22:00.",
    "alarm_volume": "Pick a volume from 0 to 100.",
    "theme": "Pick Dark, Light or Light Red.",
    "alarm_sound": "Pick one of the listed sounds.",
}
