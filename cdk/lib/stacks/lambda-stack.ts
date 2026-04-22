import * as cdk    from 'aws-cdk-lib';
import * as ecr    from 'aws-cdk-lib/aws-ecr';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

interface LambdaStackProps extends cdk.StackProps {
  mlRepo: ecr.Repository;
}

/**
 * Creates the SkinSense ML inference Lambda function.
 *
 * The function is deployed as a container image from ECR, which
 * supports images up to 10 GB — large enough for any vision model.
 *
 * Deploy order:
 *   1. Deploy EcrStack  → creates the ECR repo
 *   2. Push ML image    → GitHub Actions pushes to ECR after code changes
 *   3. Deploy this stack → creates the Lambda referencing the ECR image
 *
 * Cold starts: the first invocation after a period of inactivity will
 * take 10–30 s while the container and model load. For latency-sensitive
 * use, enable provisioned concurrency on the function alias (adds cost).
 */
export class LambdaStack extends cdk.Stack {
  public readonly mlFunction: lambda.DockerImageFunction;

  constructor(scope: Construct, id: string, props: LambdaStackProps) {
    super(scope, id, props);

    this.mlFunction = new lambda.DockerImageFunction(this, 'MlInference', {
      functionName: 'skinsense-ml-inference',
      description:  'SkinSense skin cancer classification model',
      code: lambda.DockerImageCode.fromEcr(props.mlRepo, {
        tagOrDigest: 'latest',
      }),
      memorySize: 2048,                   // Adjust based on model size
      timeout:    cdk.Duration.seconds(30),
      environment: {
        // Add model-specific env vars here (e.g. S3 bucket for weights)
      },
    });

    // Allow the EC2 instance role to invoke this function.
    // The role ARN is passed in as a context value set after EC2 stack deploy.
    const ec2RoleArn = this.node.tryGetContext('ec2RoleArn');
    if (ec2RoleArn) {
      this.mlFunction.grantInvoke(
        new cdk.aws_iam.ArnPrincipal(ec2RoleArn)
      );
    }

    new cdk.CfnOutput(this, 'FunctionName', { value: this.mlFunction.functionName });
    new cdk.CfnOutput(this, 'FunctionArn',  { value: this.mlFunction.functionArn });
  }
}
