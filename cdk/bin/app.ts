#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { EcrStack }      from '../lib/stacks/ecr-stack';
import { Ec2Stack }      from '../lib/stacks/ec2-stack';
import { FrontendStack } from '../lib/stacks/frontend-stack';
import { LambdaStack }   from '../lib/stacks/lambda-stack';

const app = new cdk.App();

const env: cdk.Environment = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region:  process.env.CDK_DEFAULT_REGION ?? 'us-east-1',
};

// ── Deploy order ──────────────────────────────────────────────────────────
// 1. EcrStack        — creates ECR repos (Lambda and EC2 need these first)
// 2. Push ML image   — GitHub Actions pushes skinsense-ml to ECR
// 3. Ec2Stack        — EC2 instance with IAM role referencing Lambda
// 4. LambdaStack     — Lambda function referencing the ECR image
// 5. FrontendStack   — S3 + CloudFront (independent)

const ecrStack = new EcrStack(app, 'SkinSenseEcrStack', { env });

const ec2Stack = new Ec2Stack(app, 'SkinSenseEc2Stack', { env });
ec2Stack.addDependency(ecrStack);

const lambdaStack = new LambdaStack(app, 'SkinSenseLambdaStack', {
  env,
  mlRepo: ecrStack.repositories.ml,
});
lambdaStack.addDependency(ecrStack);

new FrontendStack(app, 'SkinSenseFrontendStack', { env });

cdk.Tags.of(app).add('Project', 'SkinSense');
