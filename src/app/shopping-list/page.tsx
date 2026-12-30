export const dynamic = 'force-dynamic'

import { withTenantFromHeaders } from '@/lib/tenant-context'
import { getShoppingList } from '@/lib/services/shopping-list-service'
import { ShoppingListClient } from '@/components/shopping-list/shopping-list-client'

export default async function ShoppingListPage() {
  return withTenantFromHeaders(async () => {
    const { open, done } = await getShoppingList()
    return <ShoppingListClient open={open} done={done} />
  })
}
