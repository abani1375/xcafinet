import { UserRole, type Prisma } from '@prisma/client'

export const colleagueTeamRoomKey = 'staff:colleague-team'

function managerRoomKey(operatorId: string) {
  return `staff:manager:${operatorId}`
}

export async function ensureStaffChatRooms(prisma: Prisma.TransactionClient) {
  const staff = await prisma.user.findMany({
    where: { role: { in: [UserRole.ADMIN, UserRole.OPERATOR] }, isActive: true },
    select: { id: true, role: true },
  })
  const admins = staff.filter((user) => user.role === UserRole.ADMIN)
  const operators = staff.filter((user) => user.role === UserRole.OPERATOR)
  const staffRooms = await prisma.conversation.findMany({
    where: { systemKey: { startsWith: 'staff:' } },
    select: { id: true },
  })
  if (staffRooms.length) {
    await prisma.conversationParticipant.deleteMany({
      where: {
        conversationId: { in: staffRooms.map(({ id }) => id) },
        userId: { notIn: staff.map(({ id }) => id) },
      },
    })
  }

  const teamRoom = await prisma.conversation.upsert({
    where: { systemKey: colleagueTeamRoomKey },
    create: {
      type: 'COLLEAGUE',
      status: 'OPEN',
      systemKey: colleagueTeamRoomKey,
      participants: { create: staff.map(({ id }) => ({ userId: id })) },
    },
    update: {},
    select: { id: true },
  })
  await prisma.conversationParticipant.createMany({
    data: staff.map(({ id }) => ({ conversationId: teamRoom.id, userId: id })),
    skipDuplicates: true,
  })

  for (const operator of operators) {
    const memberIds = [...new Set([...admins.map(({ id }) => id), operator.id])]
    const managerRoom = await prisma.conversation.upsert({
      where: { systemKey: managerRoomKey(operator.id) },
      create: {
        type: 'ADMIN_PRIVATE',
        status: 'OPEN',
        systemKey: managerRoomKey(operator.id),
        operatorId: operator.id,
        participants: { create: memberIds.map((userId) => ({ userId })) },
      },
      update: {},
      select: { id: true },
    })
    await prisma.conversationParticipant.createMany({
      data: memberIds.map((userId) => ({ conversationId: managerRoom.id, userId })),
      skipDuplicates: true,
    })
  }
}
