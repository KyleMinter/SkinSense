import * as cdk    from 'aws-cdk-lib';
import * as ec2    from 'aws-cdk-lib/aws-ec2';
import * as iam    from 'aws-cdk-lib/aws-iam';
import * as ssm    from 'aws-cdk-lib/aws-ssm';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as fs     from 'fs';
import * as path   from 'path';
import { Construct } from 'constructs';

export class Ec2Stack extends cdk.Stack {
  public readonly instance:      ec2.Instance;
  public readonly instanceRole:  iam.Role;
  public readonly dbSecret:      secretsmanager.Secret;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const vpc = ec2.Vpc.fromLookup(this, 'DefaultVpc', { isDefault: true });

    // ── Secrets Manager ───────────────────────────────────────────────────
    // Secrets are created here and fetched by the EC2 startup script at
    // boot time. No secrets are stored in code, config files, or GitHub.
    this.dbSecret = new secretsmanager.Secret(this, 'DbSecret', {
      secretName: '/skinsense/db',
      description: 'SkinSense PostgreSQL credentials',
      generateSecretString: {
        secretStringTemplate: JSON.stringify({
          username: 'skinsense',
          dbname:   'skinsense',
        }),
        generateStringKey: 'password',
        excludePunctuation: true,
        passwordLength: 32,
      },
    });

    // ── Security group ────────────────────────────────────────────────────
    const sg = new ec2.SecurityGroup(this, 'AppSg', {
      vpc,
      description:     'SkinSense app server',
      allowAllOutbound: true,
    });
    sg.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(8080), 'Spring Boot API');
    sg.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(22),   'SSH');

    // ── IAM role ──────────────────────────────────────────────────────────
    this.instanceRole = new iam.Role(this, 'InstanceRole', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonSSMManagedInstanceCore'),
      ],
    });

    // Pull images from ECR
    this.instanceRole.addToPolicy(new iam.PolicyStatement({
      actions: [
        'ecr:GetAuthorizationToken',
        'ecr:BatchGetImage',
        'ecr:GetDownloadUrlForLayer',
      ],
      resources: ['*'],
    }));

    // Read secrets from Secrets Manager
    this.dbSecret.grantRead(this.instanceRole);

    // Invoke the ML Lambda
    this.instanceRole.addToPolicy(new iam.PolicyStatement({
      actions:   ['lambda:InvokeFunction'],
      resources: [`arn:aws:lambda:${this.region}:${this.account}:function:skinsense-ml-inference`],
    }));

    // Read docker-compose from S3
    this.instanceRole.addToPolicy(new iam.PolicyStatement({
      actions:   ['s3:GetObject'],
      resources: ['arn:aws:s3:::skinsense-frontend/deploy/*'],
    }));

    // ── EC2 instance ──────────────────────────────────────────────────────
    this.instance = new ec2.Instance(this, 'AppServer', {
      vpc,
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.SMALL),
      machineImage: ec2.MachineImage.latestAmazonLinux2023(),
      securityGroup: sg,
      role: this.instanceRole,
      blockDevices: [{
        deviceName: '/dev/xvda',
        volume: ec2.BlockDeviceVolume.ebs(30, {
          volumeType: ec2.EbsDeviceVolumeType.GP3,
          encrypted:  true,
        }),
      }],
      userData: ec2.UserData.custom(
        fs.readFileSync(
          path.join(__dirname, '../../../scripts/ec2-startup.sh'),
          'utf-8'
        )
      ),
    });

    // ── Elastic IP ────────────────────────────────────────────────────────
    const eip = new ec2.CfnEIP(this, 'ElasticIp', {
      domain:     'vpc',
      instanceId: this.instance.instanceId,
    });

    // Store instance ID for GitHub Actions
    new ssm.StringParameter(this, 'InstanceIdParam', {
      parameterName: '/skinsense/ec2/instance-id',
      stringValue:   this.instance.instanceId,
    });

    new cdk.CfnOutput(this, 'InstanceId',   { value: this.instance.instanceId });
    new cdk.CfnOutput(this, 'ElasticIp',    { value: eip.ref });
    new cdk.CfnOutput(this, 'DbSecretArn',  { value: this.dbSecret.secretArn });
  }
}
