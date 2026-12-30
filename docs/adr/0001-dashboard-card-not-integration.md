# 1. Build a dashboard card, not an integration

**Status:** proposed, 2026-12-28

**Context.** Integrations run in Python inside Home Assistant and provide devices and entities. Cards run in the browser and display existing data. The map already exists in Zigbee2MQTT.

**Decision.** Build a card only.

**Consequences.** One language and one release file. Users must add a small YAML sensor once (no longer true: since [ADR 2](0002-template-sensor-as-data-source.md) it is optional). If this proves to be the main obstacle, a companion integration that creates the sensor can follow.
