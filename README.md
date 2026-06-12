# HotpotQA Knowledge Query System

A web-based query system for HotpotQA dataset with multi-hop question answering, clustering, and visualization.

## Features

- **Multi-hop Query**: Support complex question answering with multiple supporting facts
- **Knowledge Graph Visualization**: Interactive graph visualization using Vis.js
- **Clustering**: Topic-based entity grouping
- **Statistics**: Data distribution and analytics
- **Query History**: Quick access to recent queries

## Project Structure

```
.
├── .github/workflows/     # GitHub Actions deployment
├── .venv/                 # Python virtual environment
├── data/                  # HotpotQA dataset
├── web/                   # Web application
│   ├── index.html         # Main HTML page
│   ├── style.css          # Styles
│   ├── data.js            # Data and helper functions
│   └── app.js             # Application logic
├── download_dataset.py    # Dataset download script
├── create_mock_data.py    # Mock data generation
├── import_to_arango.py    # ArangoDB import script
└── README.md
```

## Quick Start

### Run locally

```bash
cd web
python -m http.server 8000
```

Then open http://localhost:8000 in your browser.

### Download Real Dataset

Ensure your proxy is running, then:

```bash
.venv\Scripts\python.exe download_dataset.py
```

### Import to ArangoDB

```bash
.venv\Scripts\python.exe import_to_arango.py
```

## ArangoDB Configuration

```python
from arango import ArangoClient
client = ArangoClient(hosts='http://192.168.248.128:8529')
```

## Deployment

This project is configured for automatic deployment to GitHub Pages on every push to the main branch.

## Technologies

- **Frontend**: HTML5, CSS3, JavaScript
- **Visualization**: Vis.js, Chart.js
- **Database**: ArangoDB
- **Dataset**: HotpotQA (distractor version)

## License

MIT