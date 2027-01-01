import { AuthProps as AwsAuthProps, getAuthHeaders as getAwsAuthHeaders } from './aws-auth';

type AuthProps = Omit<AwsAuthProps, 'serviceName' | 'awsSecretAccessKey' | 'awsProfile'> & {
  awsSecretKey: string | null | undefined;
};

export const getAuthHeaders = (
  req: RequestInit,
  { awsSecretKey, ...props }: AuthProps,
): Promise<Record<string, string>> =>
  getAwsAuthHeaders(req, { ...props, awsSecretAccessKey: awsSecretKey, serviceName: 'bedrock' });
