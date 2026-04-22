import * as cdk from 'aws-cdk-lib';
import * as ecr  from 'aws-cdk-lib/aws-ecr';
import { Construct } from 'constructs';

export interface SkinSenseRepositories {
  api:       ecr.Repository;
  ml:        ecr.Repository;
  ingestion: ecr.Repository;
}

export class EcrStack extends cdk.Stack {
  public readonly repositories: SkinSenseRepositories;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // Three repos: api (EC2 container), ml (Lambda image), ingestion (EC2 container).
    // Postgres uses the official public image directly — no custom image needed.
    const names = ['api', 'ml', 'ingestion'] as const;

    const makeRepo = (name: string) =>
      new ecr.Repository(this, `Repo-${name}`, {
        repositoryName:     `skinsense-${name}`,
        removalPolicy:      cdk.RemovalPolicy.RETAIN,
        imageTagMutability: ecr.TagMutability.MUTABLE,
        lifecycleRules: [{
          maxImageCount: 10,
          description:   'Keep last 10 images',
        }],
      });

    this.repositories = {
      api:       makeRepo('api'),
      ml:        makeRepo('ml'),
      ingestion: makeRepo('ingestion'),
    };

    names.forEach(name => {
      new cdk.CfnOutput(this, `${name}RepoUri`, {
        value: this.repositories[name].repositoryUri,
      });
    });
  }
}
