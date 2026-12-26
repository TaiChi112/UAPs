import {
  asCertificateId,
  type NewCertificateDraft,
  type VaultCertificate,
} from "@uaps/shared/resume-builder";

import type { Certificate } from "../../../generated/prisma/client";
import { prisma } from "../../prisma";
import { RepositoryNotFoundError } from "../repository-errors";
import type { VaultBackendUserId } from "../vault-backend.types";

const mapCertificate = (certificate: Certificate): VaultCertificate => ({
  id: asCertificateId(certificate.certificateId),
  name: certificate.name,
  year: certificate.year ?? "",
});

export class CertificateRepository {
  async listByUser(userId: VaultBackendUserId): Promise<VaultCertificate[]> {
    const certificates = await prisma.certificate.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    });

    return certificates.map(mapCertificate);
  }

  async create(
    userId: VaultBackendUserId,
    input: NewCertificateDraft,
  ): Promise<VaultCertificate> {
    const certificate = await prisma.certificate.create({
      data: {
        userId,
        name: input.name.trim(),
        year: input.year.trim(),
      },
    });

    return mapCertificate(certificate);
  }

  async update(
    userId: VaultBackendUserId,
    certificateId: string,
    input: NewCertificateDraft,
  ): Promise<VaultCertificate> {
    const existing = await prisma.certificate.findFirst({
      where: { certificateId, userId },
      select: { certificateId: true },
    });

    if (!existing) {
      throw new RepositoryNotFoundError("Resume builder certificate");
    }

    const certificate = await prisma.certificate.update({
      where: { certificateId: existing.certificateId },
      data: {
        name: input.name.trim(),
        year: input.year.trim(),
      },
    });

    return mapCertificate(certificate);
  }

  async delete(
    userId: VaultBackendUserId,
    certificateId: string,
  ): Promise<boolean> {
    const deleted = await prisma.certificate.deleteMany({
      where: {
        certificateId,
        userId,
      },
    });

    return deleted.count > 0;
  }
}
