import { describe, expect, it } from "bun:test";

import type { SavedResume } from "@uaps/shared/resume-builder";

import { createApp } from "../app";
import {
  createSessionToken,
  getSessionCookieName,
  type SessionPayload,
} from "../auth";
import {
  mapPublicResumeRecord,
  type PrismaPublicResumeRecord,
} from "../db/repositories/entities/resume.mapper";
import { formatError } from "./http-errors";
import {
  createStubRepository,
  emptyVault,
  TEST_USER_ID,
  TEST_UUID,
} from "./test-helpers";

const testSession: SessionPayload = {
  sub: TEST_USER_ID,
  email: "tester@uaps.local",
  name: "Test Engineer",
  githubId: "gh-123",
  githubLogin: "tester",
};

describe("Resume builder API routes & error handling", () => {
  it("returns 401 on protected routes when unauthenticated", async () => {
    const testApp = createApp({
      repository: createStubRepository(),
      resolveSession: async () => null,
    });

    const endpoints = [
      new Request("http://localhost/v1/resume-builder/snapshot"),
      new Request("http://localhost/v1/resume-builder/resumes/public"),
      new Request(`http://localhost/v1/resume-builder/skills/${TEST_UUID}`, {
        method: "DELETE",
      }),
      new Request("http://localhost/v1/resume-builder/export/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    ];

    for (const req of endpoints) {
      const res = await testApp.handle(req);
      expect(res.status).toBe(401);
    }
  });

  it("returns Zod 400 on invalid /export/preview payload and 200 PDF on valid payload", async () => {
    const token = await createSessionToken(testSession);
    const cookieHeader = `${getSessionCookieName()}=${encodeURIComponent(token)}`;
    const testApp = createApp({
      repository: createStubRepository(),
      resolveSession: async () => testSession,
    });

    const badRes = await testApp.handle(
      new Request("http://localhost/v1/resume-builder/export/preview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookieHeader,
        },
        body: JSON.stringify({ resume: { title: "" }, vault: {} }),
      }),
    );
    expect(badRes.status).toBe(400);
    const badBody = (await badRes.json()) as { error: { code: string } };
    expect(badBody.error.code).toBe("VALIDATION_ERROR");

    const goodRes = await testApp.handle(
      new Request("http://localhost/v1/resume-builder/export/preview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookieHeader,
        },
        body: JSON.stringify({
          resume: {
            id: TEST_UUID,
            title: "Backend Engineer Resume",
            date: "26 Dec 2026",
            status: "Draft",
            config: {
              targetRole: "Backend Engineer",
              targetCompany: "UAPs",
              summary: "Distributed systems engineer.",
              selectedSkills: [],
              selectedProjects: [],
              selectedExperience: [],
              selectedCerts: [],
              selectedAwards: [],
              sectionOrder: ["skills", "projects"],
            },
          },
          vault: emptyVault,
        }),
      }),
    );
    expect(goodRes.status).toBe(200);
    expect(goodRes.headers.get("content-type")).toBe("application/pdf");
  });

  it("returns 404 on missing deletes and 400 on invalid UUID route params", async () => {
    const testApp = createApp({
      repository: createStubRepository(),
      resolveSession: async () => testSession,
    });

    const deleteTargets = [
      `/v1/resume-builder/skills/${TEST_UUID}`,
      `/v1/resume-builder/projects/${TEST_UUID}`,
      `/v1/resume-builder/experiences/${TEST_UUID}`,
      `/v1/resume-builder/certificates/${TEST_UUID}`,
      `/v1/resume-builder/awards/${TEST_UUID}`,
      `/v1/resume-builder/resumes/${TEST_UUID}`,
    ];

    for (const path of deleteTargets) {
      const res = await testApp.handle(
        new Request(`http://localhost${path}`, { method: "DELETE" }),
      );
      expect(res.status).toBe(404);
    }

    const invalidUuidRes = await testApp.handle(
      new Request("http://localhost/v1/resume-builder/skills/not-a-uuid", {
        method: "DELETE",
      }),
    );
    expect(invalidUuidRes.status).toBe(400);
  });

  it("redacts private email and phone on public feed resumes", async () => {
    const mockPublicRecord = {
      resumeId: TEST_UUID,
      userId: TEST_USER_ID,
      versionName: "Public Portfolio Resume",
      targetJobTitle: "Systems Engineer",
      targetCompany: "Open Labs",
      visibility: "public",
      profileSummary: null,
      location: null,
      phone: "+66 99 999 9999",
      linkedinUrl: "https://linkedin.com/in/public-dev",
      portfolioUrl: null,
      isActive: true,
      status: "Published",
      sectionOrder: ["skills", "projects"],
      createdAt: new Date("2026-12-26T00:00:00Z"),
      updatedAt: new Date("2026-12-26T00:00:00Z"),
      user: {
        userId: TEST_USER_ID,
        name: "Public Dev",
        email: "private-owner@secret.local",
        githubUrl: "https://github.com/public-dev",
        githubId: "gh-pub",
        githubLogin: "public-dev",
        avatarUrl: "https://avatars.githubusercontent.com/u/1",
        createdAt: new Date("2026-12-26T00:00:00Z"),
        updatedAt: new Date("2026-12-26T00:00:00Z"),
      },
      resumeBasic: {
        resumeId: TEST_UUID,
        fullName: "Public Dev",
        headline: "Engineer",
        email: "private-resume@secret.local",
        phone: "+66 88 888 8888",
        location: "Bangkok",
        linkedinUrl: "https://linkedin.com/in/public-dev",
        portfolioUrl: null,
        summary: "Public summary.",
        createdAt: new Date("2026-12-26T00:00:00Z"),
        updatedAt: new Date("2026-12-26T00:00:00Z"),
      },
      resumeSkills: [
        {
          resumeId: TEST_UUID,
          skillId: TEST_UUID,
          skill: {
            skillId: TEST_UUID,
            name: "TypeScript",
            category: "programming",
          },
        },
      ],
      resumeProjects: [],
      resumeExperiences: [],
      resumeCertificates: [],
      resumeAwards: [],
    } satisfies PrismaPublicResumeRecord;

    const mapped = mapPublicResumeRecord(mockPublicRecord);
    expect(mapped.vaultData?.basicInfo.name).toBe("Public Dev");
    expect(mapped.vaultData?.basicInfo.email).toBe("");
    expect(mapped.vaultData?.basicInfo.phone).toBe("");
    expect(mapped.vaultData?.basicInfo.linkedin).toBe(
      "https://linkedin.com/in/public-dev",
    );

    const testApp = createApp({
      repository: createStubRepository({
        getPublicResumes: async () => [mapped],
      }),
      resolveSession: async () => testSession,
    });

    const res = await testApp.handle(
      new Request("http://localhost/v1/resume-builder/resumes/public"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; data: SavedResume[] };
    expect(body.ok).toBe(true);
    expect(body.data[0]?.vaultData?.basicInfo.email).toBe("");
    expect(body.data[0]?.vaultData?.basicInfo.phone).toBe("");
  });

  it("masks internal DB errors and exposes /health and /health/ready", async () => {
    const dbFailure = formatError(
      new Error("password authentication failed for user postgres"),
      "Unable to save resource",
    );
    expect(dbFailure.status).toBe(500);
    expect(dbFailure.body.error.message).toBe("Unable to save resource");
    expect(dbFailure.body.error.message).not.toContain("postgres");

    const conflictFailure = formatError(
      { code: "23505", detail: "Key (email)=(secret@x.com) already exists" },
      "Unable to save resource",
    );
    expect(conflictFailure.status).toBe(409);
    expect(conflictFailure.body.error.message).not.toContain("secret@x.com");

    const readyApp = createApp({
      repository: createStubRepository(),
      checkReady: async () => true,
    });
    expect(
      (await readyApp.handle(new Request("http://localhost/v1/health"))).status,
    ).toBe(200);
    expect(
      (await readyApp.handle(new Request("http://localhost/v1/health/ready")))
        .status,
    ).toBe(200);

    const unreadyApp = createApp({
      repository: createStubRepository(),
      checkReady: async () => false,
    });
    expect(
      (await unreadyApp.handle(new Request("http://localhost/v1/health/ready")))
        .status,
    ).toBe(503);
  });
});
