# SkinSense

Skin cancer analysis platform — ML-powered image diagnosis backed by GLOBOCAN epidemiological data.

## Architecture

```
Internet
  │
  ├── CloudFront → S3                    (React SPA)
  │
  └── EC2 :8080                          (Spring Boot API — only public port)
        │
        ├── Docker private network (skinsense-net)
        │     ├── api        :8080   Spring Boot  (ECR image)
        │     ├── ingestion  :8001   Python        (ECR image)
        │     └── postgres   :5432   PostgreSQL    (official postgres:16-alpine)
        │
        └── AWS SDK → Lambda
                        └── skinsense-ml-inference   Python ML model (ECR image)
```

Postgres uses the official public image directly — no custom image is built or stored in ECR.
All database credentials live in **AWS Secrets Manager** and are fetched by the EC2 instance at boot.
The ML model runs as a **Lambda function** (container image) invoked by the Spring Boot API via the AWS SDK.

---

## Repository Layout

```
/
├── .github/workflows/
│   ├── ci.yml          Tests on every PR and push to master
│   └── deploy.yml      Deploys to AWS on push to master
├── cdk/                AWS infrastructure (TypeScript CDK)
│   └── lib/stacks/
│       ├── ecr-stack.ts      ECR repos: api, ml, ingestion
│       ├── ec2-stack.ts      EC2 instance, IAM, Secrets Manager
│       ├── lambda-stack.ts   ML inference Lambda function
│       └── frontend-stack.ts S3 + CloudFront
├── backend/
│   ├── api/            Spring Boot REST API (Java 21 / Maven)
│   │   └── src/main/resources/db/migration/   Flyway migrations
│   ├── ml-model/       Lambda-based ML inference (Python)
│   │   ├── lambda_handler.py   Lambda entry point
│   │   ├── model.py            Classifier (swap in your real model here)
│   │   └── Dockerfile          Uses AWS Lambda Python base image
│   └── ingestion/      GLOBOCAN data ingestion service (Python)
│       ├── pipeline.py     Single implementation of all ingestion logic
│       ├── cli.py          Entry point 1 — command line
│       ├── server.py       Entry point 2 — HTTP (called by Spring Boot API)
│       └── Dockerfile
├── frontend/           npm workspace
│   ├── shared/         Shared API client, hooks, types (@skinsense/shared)
│   ├── web/            React + Vite (@skinsense/web)
│   └── mobile/         React Native + Expo (@skinsense/mobile)
├── scripts/
│   └── ec2-startup.sh  EC2 user data — runs once on first boot
├── docker-compose.yml  Local dev (api, ingestion, postgres)
└── .env.example        Environment variable reference
```

---

## Local Development

**Prerequisites:** Docker, Java 21, Node 20, Python 3.11

```bash
cp .env.example .env
# Edit .env — set POSTGRES_PASSWORD to anything for local dev

docker-compose up --build

# API:      http://localhost:8080
# Postgres: localhost:5432
```

---

## Installing Dependencies

### Spring Boot API

**Maven CLI**
```bash
cd backend/api
mvn install          # downloads all dependencies to ~/.m2
mvn spring-boot:run -Dspring-boot.run.profiles=local   # run locally
```

**IntelliJ IDEA**
1. File → Open → select `backend/api/pom.xml` → Open as Project
2. IntelliJ automatically imports all Maven dependencies on open
3. Run `ApiApplication.java` with the `local` profile:
   - Edit Run Configuration → Add VM option: `-Dspring.profiles.active=local`

**VS Code**
1. Install the [Extension Pack for Java](https://marketplace.visualstudio.com/items?itemName=vscjava.vscode-java-pack)
2. Open `backend/api/` — VS Code detects `pom.xml` and imports dependencies automatically

### Ingestion service

```bash
cd backend/ingestion
pip install -r requirements.txt

# Run the server locally
uvicorn server:app --reload --port 8001

# Or run via CLI
python cli.py ingest --db-url postgresql://skinsense:changeme@localhost:5432/skinsense
```

### ML model (Lambda)

```bash
cd backend/ml-model
pip install -r requirements.txt
# Add your model framework to requirements.txt before this step
# (e.g. torch==2.2.1 or tensorflow==2.15.0)
```

---

## Testing the ML Model Locally

The ML model runs as a Lambda in production and is not in `docker-compose.yml`.
There are three ways to test it locally, in order of how closely they match production:

### Option 1 — Lambda Runtime Interface Emulator (closest to production)

The `public.ecr.aws/lambda/python:3.11` base image bundles the Lambda Runtime Interface
Emulator (RIE). Running the container locally lets you POST to it exactly as Lambda does
in AWS — same entry point, same event format, same response format.

```bash
cd backend/ml-model

# Build the image
docker build -t skinsense-ml-local .

# Run with the RIE on port 9000
docker run -p 9000:8080 skinsense-ml-local

# In a second terminal, invoke it with a test payload
# The image must be base64-encoded
IMAGE_B64=$(base64 -i /path/to/test-image.jpg)
curl -X POST http://localhost:9000/2015-03-31/functions/function/invocations \
  -H "Content-Type: application/json" \
  -d "{\"image_base64\": \"$IMAGE_B64\"}"
```

Expected response:
```json
{
  "prediction": "melanocytic_nevi",
  "confidence": 0.4821,
  "probabilities": { "melanoma": 0.12, "melanocytic_nevi": 0.48, ... }
}
```

### Option 2 — Direct Python invocation (fastest for model development)

Call `lambda_handler.handler()` directly from a Python script. No Docker needed,
useful for rapid iteration on `model.py`.

```bash
cd backend/ml-model
python - << 'EOF'
import base64, json
from lambda_handler import handler

with open("/path/to/test-image.jpg", "rb") as f:
    image_b64 = base64.b64encode(f.read()).decode()

result = handler({"image_base64": image_b64}, None)
print(json.dumps(result, indent=2))
EOF
```

### Option 3 — Invoke the deployed Lambda

Once deployed to AWS, invoke via the CLI. Useful for smoke-testing after a deploy.

```bash
IMAGE_B64=$(base64 -i /path/to/test-image.jpg)
aws lambda invoke \
  --function-name skinsense-ml-inference \
  --payload "{\"image_base64\": \"$IMAGE_B64\"}" \
  --cli-binary-format raw-in-base64-out \
  response.json
cat response.json
```

---

## DB Schema Migrations (Flyway)

Schema is managed entirely by Flyway inside the Spring Boot API. Postgres itself uses the
official `postgres:16-alpine` image — no custom Dockerfile, no init scripts.

**Adding a migration:**
1. Create `backend/api/src/main/resources/db/migration/V2__your_description.sql`
2. Start the app — Flyway runs the new file and records it in `flyway_schema_history`
3. Never edit a file that has already been applied

Flyway also runs automatically in CI — Testcontainers starts a fresh Postgres and Flyway
migrates it before any test executes.

---

## AWS Infrastructure

### First-time deploy sequence

```bash
cd cdk && npm install

npx cdk bootstrap aws://ACCOUNT_ID/REGION

# Step 1 — create ECR repositories
npx cdk deploy SkinSenseEcrStack

# Step 2 — push the initial ML model image (Lambda needs this before it can be created)
REGISTRY=123456789012.dkr.ecr.us-east-1.amazonaws.com
aws ecr get-login-password | docker login --username AWS --password-stdin $REGISTRY
docker build -t $REGISTRY/skinsense-ml:latest backend/ml-model
docker push $REGISTRY/skinsense-ml:latest

# Step 3 — deploy remaining stacks
npx cdk deploy SkinSenseEc2Stack SkinSenseLambdaStack SkinSenseFrontendStack
```

### Stacks

| Stack | What it creates |
|-------|----------------|
| `SkinSenseEcrStack` | ECR repos: `api`, `ml`, `ingestion` |
| `SkinSenseEc2Stack` | EC2 t3.small, IAM role, security group, Elastic IP, Secrets Manager secret |
| `SkinSenseLambdaStack` | Lambda function `skinsense-ml-inference` from ECR container image |
| `SkinSenseFrontendStack` | S3 bucket + CloudFront distribution |

### Secrets Manager

The CDK `Ec2Stack` creates `/skinsense/db` with an auto-generated 32-character password.
`ec2-startup.sh` fetches it at boot and writes `/app/.env`. No passwords exist in the repo.

To rotate credentials: update the secret in AWS → reboot the EC2 instance → containers restart with the new password.

---

## CI/CD

### CI (`ci.yml`) — runs on every PR

| Job | What it does |
|-----|-------------|
| `test-api` | Testcontainers starts Postgres, Flyway migrates, Spring Boot tests run |
| `test-web` | Type-checks shared and web packages, then runs Vitest |

### Deploy (`deploy.yml`) — runs on push to master

Each job only runs when its module's files change.

| Job | Trigger | What it does |
|-----|---------|-------------|
| `build-api` | `backend/api/**` | Maven build → ECR push → SSM restart |
| `build-ml-model` | `backend/ml-model/**` | ECR push → `lambda update-function-code` |
| `build-ingestion` | `backend/ingestion/**` | ECR push → SSM restart |
| `deploy-cdk` | `cdk/**` | `cdk deploy --all` |
| `deploy-frontend` | `frontend/**` | S3 sync → CloudFront invalidation |

The ML model and EC2 containers have independent deploy paths. A change to `backend/ml-model/`
updates the Lambda only. A change to `backend/api/` restarts the EC2 container only.

### Required GitHub Secrets

| Secret | Source |
|--------|--------|
| `AWS_ACCESS_KEY_ID` | IAM user |
| `AWS_SECRET_ACCESS_KEY` | IAM user |
| `AWS_REGION` | e.g. `us-east-1` |
| `AWS_ACCOUNT_ID` | 12-digit account ID |
| `EC2_INSTANCE_ID` | Output of `SkinSenseEc2Stack` |
| `S3_BUCKET_NAME` | Output of `SkinSenseFrontendStack` |
| `CLOUDFRONT_DISTRIBUTION_ID` | Output of `SkinSenseFrontendStack` |
| `API_BASE_URL` | `http://<elastic-ip>:8080` |

---

## Testing

### Spring Boot API

```bash
cd backend/api && mvn test
```

| File | Type | Purpose |
|------|------|---------|
| `BaseIntegrationTest.java` | Base class | Testcontainers Postgres + Flyway migrations. Extend for any DB test. |
| `ApiApplicationTests.java` | Integration | Verifies the full Spring context loads against a real DB. |
| `HealthControllerTest.java` | Unit (`@WebMvcTest`) | Tests the `/health` endpoint. Shows the pattern for controller unit tests. |

### React web

```bash
cd frontend
npm install
npm run test -w web -- --run
```

`src/test/App.test.tsx` — smoke test confirming the app renders. Add new tests alongside
components as you build them.

---

## Frontend Shared Code

`@skinsense/shared` is consumed by both `web` and `mobile`. Business logic lives here;
platform packages contain rendering code only.

```bash
cd frontend && npm install
npm run dev          # Vite dev server → http://localhost:5173
cd mobile && npx expo start   # Expo → iOS/Android
```

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `POSTGRES_DB` | `skinsense` | Database name |
| `POSTGRES_USER` | `skinsense` | Database user |
| `POSTGRES_PASSWORD` | — | Local: set in `.env`. EC2: fetched from Secrets Manager. |
| `SPRING_PROFILES_ACTIVE` | `docker` | Spring profile |
| `INGESTION_SERVICE_URL` | `http://skinsense-ingestion:8001` | Ingestion container (Docker network name) |
| `ML_FUNCTION_NAME` | `skinsense-ml-inference` | Lambda function invoked for ML inference |
| `ECR_REGISTRY` | _(empty)_ | Set on EC2 to pull api/ingestion images from ECR |
