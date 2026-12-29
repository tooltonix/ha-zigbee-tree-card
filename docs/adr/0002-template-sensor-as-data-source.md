# 2. Two ways to read the Zigbee2MQTT map

**Status:** accepted, 2026-12-29

**Context.** The card needs the last network map.

| Option | For | Against |
|---|---|---|
| Card subscribes to MQTT | No setup | Administrators only; the map exists only in that browser |
| MQTT sensor | Simple | State is lost on restart, because the response is not retained |
| Trigger-based template sensor | Works for all users; shared; restored after a restart | One YAML block to add |
| Own integration | Best setup experience | Second code base in Python |

**Decision.** Support both the direct subscription and the template sensor. If the sensor exists, it wins. Scans are requested through a button and an automation, because Home Assistant lets only administrators publish MQTT messages, even inside a script.

**Consequences.** Administrators can try the card without setup. The sensor adds access for the whole household and a persistent map. Two adapters must be tested, but both read the same response format and share one parser. The card mentions the sensor only when a user needs it.
