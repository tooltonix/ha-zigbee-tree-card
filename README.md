# Zigbee Tree Card

Your Zigbee mesh on a Home Assistant dashboard: a compact list for the phone, a drawn tree or rings for the big screen.

> **Status: in development.** The list view works, but there is no release yet. Start with [docs/spec.md](docs/spec.md).

The card answers these questions at a glance:

- Which router does each device connect through?
- How good is each link?
- Is the device alive, and how full is its battery?
- Where are the problems, what probably caused them, and what can I do?

```text
Coordinator
├─ Hallway plug            last seen just now         152
│  ├─ Kitchen window       100 % · 2 min ago          144
│  └─ Desk plug            last seen just now         196
│     └─ Office sensor     98 % · 4 min ago           176
└─ Pantry plug             last seen 1 min ago         92
```

Zigbee2MQTT comes first and ZHA follows, see the [roadmap](docs/roadmap.md).

## Documentation

| Document | Content |
|---|---|
| [Specification](docs/spec.md) | Goals, behaviour, configuration, acceptance criteria |
| [Feature comparison](docs/comparison.md) | What the best existing card does and what this one adds |
| [Architecture](docs/architecture.md) | Data flow, modules, tree algorithm, tooling |
| [Testing](docs/testing.md) | Test-driven workflow, test layers, end-to-end setup |
| [Roadmap](docs/roadmap.md) | Milestones and definition of done |
| [Decisions](docs/adr/README.md) | Why the main choices were made |
| [Contributing](CONTRIBUTING.md) | Workflow, commits, releases |

## Before the first release

This README still needs installation steps, screenshots, a link to a live demo and a troubleshooting section.

## License

[MIT](LICENSE)
