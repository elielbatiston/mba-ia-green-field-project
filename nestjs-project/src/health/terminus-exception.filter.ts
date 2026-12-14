import { Catch, ServiceUnavailableException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

/** Keeps the Terminus report as the body, bypassing the global error shape. */
@Catch(ServiceUnavailableException)
export class TerminusExceptionFilter extends BaseExceptionFilter {}
