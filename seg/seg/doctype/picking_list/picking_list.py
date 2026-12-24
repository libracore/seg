# Copyright (c) 2026, libracore AG and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import flt


class PickingList(Document):
	pass

#Update Sales Order on Submit or Cancel of Document
def update_so(self, event):
    #Update Sales Order
    actual_pl_qty = frappe.get_value("Sales Order", self.get('sales_order'), "picking_list_qty") or 0
    if event == "on_submit":
        new_pl_qty = actual_pl_qty + 1
    else:
        new_pl_qty = actual_pl_qty - 1
    frappe.set_value("Sales Order", self.get('sales_order'), "picking_list_qty", new_pl_qty)
    
    #Update Sales Order Items
    bundle_parent_rows = {}
    for item in self.items:
        if not item.belongs_to_product_bundle:
            actual_qty = frappe.get_value("Sales Order Item", item.get('so_detail'), "picking_list_qty") or 0
            if event == "on_submit":
                new_qty = actual_qty + flt(item.get('qty'))
            else:
                new_qty = actual_qty - flt(item.get('qty'))
            frappe.set_value("Sales Order Item", item.get('so_detail'), "picking_list_qty", new_qty)
        else:
            #Bundle rows reference their Parent Sales Order Item
            bundle_parent_rows.setdefault(item.get('so_detail'), []).append(item)
    
    #Release the picking claim of Bundle Parent Sales Order Items on Cancel
    if event == "on_cancel":
        for so_item, rows in bundle_parent_rows.items():
            picked_qty = get_picked_bundle_parent_qty(rows)
            if picked_qty is None:
                frappe.log_error("Picking List Cancel Error", "Could not derive picked qty of Bundle Parent Sales Order Item {0} from Picking List {1}".format(so_item, self.name))
                continue
            actual_qty = frappe.get_value("Sales Order Item", so_item, "picking_list_qty") or 0
            frappe.set_value("Sales Order Item", so_item, "picking_list_qty", actual_qty - picked_qty)

    return

def get_picked_bundle_parent_qty(rows):
    """Derive the picked qty of a Bundle Parent from its Picking List rows.

    Picking List rows only carry the child composition qty, so the parent
    qty is estimated as child row qty / Packed Item composition qty.
    Returns None when no composition can be read.
    """
    derived = []
    for row in rows:
        composition = frappe.get_value("Packed Item", row.get('product_bundle_item_name'), "qty")
        if not composition:
            continue
        derived.append(flt(row.get('qty')) / composition)
    if not derived:
        return None
    return min(derived)
