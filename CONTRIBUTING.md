# Contributing to Muddato

Thank you for your interest in contributing to Muddato! This document provides guidelines and instructions for contributing to the project.

## Code of Conduct

We are committed to providing a welcoming and inspiring community for all. Please read and adhere to our Code of Conduct (see `CODE_OF_CONDUCT.md`).

## Getting Started

### Prerequisites
- Python 3.12+
- Node.js 18+ with pnpm
- Git
- Docker (optional, for local database)

### Local Development Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/muxammadmamajonov/Installment.git
   cd Installment
   ```

2. **Backend Setup**
   ```bash
   cd backend
   cp .env.example .env
   # Fill in the .env file with your local configuration
   uv sync
   uv run alembic upgrade head
   uv run uvicorn app.main:app --reload --port 8000
   ```

3. **Frontend Setup** (in another terminal)
   ```bash
   cd frontend
   pnpm install
   pnpm dev
   ```

4. **Access the application**
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:8000
   - API Documentation: http://localhost:8000/docs

## Development Workflow

### Branch Naming
- Feature: `feature/description` (e.g., `feature/add-bulk-actions`)
- Bug fix: `fix/description` (e.g., `fix/payment-webhook-timeout`)
- Design: `design/description` (e.g., `design/command-palette`)
- Chore: `chore/description` (e.g., `chore/upgrade-dependencies`)

### Making Changes

1. **Create a feature branch**
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make your changes**
   - Write clean, readable code
   - Follow the project's style guide (see below)
   - Add tests for new functionality
   - Update documentation as needed

3. **Commit messages**
   - Use conventional commits: `type(scope): description`
   - Examples:
     - `feat(frontend): add command palette`
     - `fix(backend): correct payment webhook validation`
     - `docs: update setup instructions`
   - Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`

4. **Push and create a Pull Request**
   ```bash
   git push origin feature/your-feature-name
   ```
   - Fill in the PR template completely
   - Link related issues (closes #123)
   - Request review from maintainers

## Code Style & Quality

### Frontend (TypeScript/React)
- ESLint: `pnpm lint`
- Format: `pnpm format`
- TypeScript Check: `pnpm type-check`
- Tests: `pnpm test`

### Backend (Python)
- Format: `uv run black app/`
- Linting: `uv run ruff check app/`
- Type checking: `uv run mypy app/`
- Tests: `uv run pytest`

### Commits before pushing
- Run linters and fix issues
- Ensure all tests pass
- TypeScript: no type errors
- Python: no lint/format issues

## Testing

### Frontend
```bash
cd frontend
pnpm test                    # Run tests
pnpm test --coverage        # Coverage report
pnpm test --watch          # Watch mode
```

### Backend
```bash
cd backend
uv run pytest               # Run all tests
uv run pytest --cov        # With coverage
uv run pytest -v           # Verbose output
```

### Test Coverage Requirements
- Aim for >80% coverage on new code
- Always test edge cases and error scenarios
- Integration tests for API endpoints

## Documentation

When adding features:
1. Update relevant `.md` files in `/docs`
2. Add JSDoc comments for functions/components
3. Update API documentation (FastAPI auto-docs at `/docs`)
4. Include examples in commit description if complex

## Pull Request Process

1. **Before submitting:**
   - ✅ All tests pass
   - ✅ No linting errors
   - ✅ TypeScript types are correct
   - ✅ Code is formatted
   - ✅ Documentation is updated
   - ✅ One feature/fix per PR (keep focused)

2. **PR template must include:**
   - What: Clear description of changes
   - Why: Context and motivation
   - How: Technical approach
   - Related Issues: Link with `closes #123`
   - Testing: How you tested this change

3. **Review process:**
   - At least 1 approval required
   - All CI checks must pass
   - Address reviewer feedback
   - Maintainers will merge when ready

## Reporting Issues

### Bug Report
- Use `title: [BUG] description`
- Include: steps to reproduce, expected behavior, actual behavior
- Add: environment details, screenshots/logs if applicable

### Feature Request
- Use `title: [FEATURE] description`
- Explain: use case, proposed solution, alternatives considered

### Security Issues
- **Do not** create public issues
- Email: security@muddato.com (or use Security Policy)
- See `SECURITY.md` for details

## Performance Considerations

When contributing, be mindful of:

**Frontend:**
- Avoid unnecessary re-renders
- Use React.memo, useMemo, useCallback appropriately
- Bundle size impact (check with `pnpm build`)
- Mobile performance (test on low-end devices)

**Backend:**
- Database query optimization (avoid N+1 queries)
- Async operations (use FastAPI async patterns)
- Cache strategy for frequent queries
- Load time (target <200ms for most endpoints)

## Multi-Tenancy & Localization

This is a **multi-tenant SaaS** supporting **uz/ru locales**:

- Frontend routing: `/{locale}/{role}/{page}` (e.g., `/uz/platform/overview`)
- Always test both languages
- Use i18next keys, never hardcode strings
- Verify Uzbek/Russian text renders correctly
- Test time/number formatting per locale

## Design System

Follow the design patterns established:
- Use existing Tailwind theme (see `frontend/tailwind.config.ts`)
- Component library: check existing components before creating new ones
- Colors/spacing: use design tokens, avoid `text-[16px]` arbitrary sizes
- Mobile-first: responsive design required
- Accessibility (WCAG 2.1 AA): semantic HTML, ARIA labels, keyboard support

## Database Migrations

For schema changes:
```bash
cd backend
# Create migration
uv run alembic revision --autogenerate -m "description"
# Review the generated migration file
# Apply locally
uv run alembic upgrade head
# Commit migration file with your PR
```

**Important:** Always test migrations on local copy of production data.

## Deployment Preview

PRs are automatically deployed to staging for review. Check the GitHub Actions logs for preview URLs.

## Release Process

Maintainers handle releases:
- Semantic versioning: MAJOR.MINOR.PATCH
- Changelog: auto-generated from commits
- Frontend: deployed to Cloudflare Pages
- Backend: deployed to Fly.io

## Questions?

- 💬 GitHub Discussions: for general questions
- 📧 Email: dev-team@muddato.com
- 📖 Docs: `/docs` folder

---

**Thank you for contributing to Muddato!** 🚀
