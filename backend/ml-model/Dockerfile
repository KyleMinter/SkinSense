# AWS Lambda Python base image
# Provides the Lambda runtime — handler() is the entry point
FROM public.ecr.aws/lambda/python:3.11

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Lambda handler: <file>.<function>
CMD ["lambda_handler.handler"]
