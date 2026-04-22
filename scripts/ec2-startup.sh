#!/bin/bash
set -euo pipefail

AWS_REGION="${AWS_DEFAULT_REGION:-us-east-1}"
APP_DIR="/app"

dnf update -y
dnf install -y docker python3 curl

systemctl enable docker
systemctl start docker

mkdir -p /usr/local/lib/docker/cli-plugins
curl -SL "https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64" \
  -o /usr/local/lib/docker/cli-plugins/docker-compose
chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

mkdir -p "$APP_DIR"
cd "$APP_DIR"

# Fetch credentials from Secrets Manager — nothing sensitive is hard-coded
DB_SECRET=$(aws secretsmanager get-secret-value \
  --secret-id /skinsense/db \
  --region "$AWS_REGION" \
  --query SecretString \
  --output text)

POSTGRES_PASSWORD=$(echo "$DB_SECRET" | python3 -c "import sys,json; print(json.load(sys.stdin)['password'])")
POSTGRES_USER=$(echo "$DB_SECRET"     | python3 -c "import sys,json; print(json.load(sys.stdin)['username'])")
POSTGRES_DB=$(echo "$DB_SECRET"       | python3 -c "import sys,json; print(json.load(sys.stdin)['dbname'])")

cat > "$APP_DIR/.env" <<ENVFILE
POSTGRES_DB=${POSTGRES_DB}
POSTGRES_USER=${POSTGRES_USER}
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
SPRING_PROFILES_ACTIVE=docker
INGESTION_SERVICE_URL=http://skinsense-ingestion:8001
ML_FUNCTION_NAME=skinsense-ml-inference
ECR_REGISTRY=
AWS_REGION=${AWS_REGION}
ENVFILE

chmod 600 "$APP_DIR/.env"

# Refresh ECR token every 6 hours (12-hour TTL)
echo "0 */6 * * * root aws ecr get-login-password --region $AWS_REGION \
  | docker login --username AWS --password-stdin \
  \$(aws sts get-caller-identity --query Account --output text).dkr.ecr.$AWS_REGION.amazonaws.com \
  >> /var/log/ecr-login.log 2>&1" > /etc/cron.d/ecr-login

systemctl enable amazon-ssm-agent
systemctl start  amazon-ssm-agent

echo "Bootstrap complete."
