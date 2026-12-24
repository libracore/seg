// Copyright (c) 2026, libracore AG and contributors
// For license information, please see license.txt

frappe.pages['stock-management'].on_page_load = function(wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Stock Management',
		single_column: true
	});
    
    frappe.stock_management.add_views(page);
    frappe.stock_management.init_tabs()
}

frappe.pages['stock-management'].on_page_show = function(wrapper) {
	frappe.stock_management.show_view('stock_management');

	// load home by default
	frappe.stock_management.load_tab(frappe.stock_management.tab_instances.home);
}


frappe.stock_management = {
    tab_instances: {},
    
    init_tabs: function() {
        this.tab_instances.home = new HomePage()
        this.tab_instances.purchase_receipt = new PurchaseReceiptPage("purchase_receipt", "Wareneingang");
        this.tab_instances.stock_enter = new StockEnterPage("stock_enter", "Artikel einlagern");
        this.tab_instances.stock_transfer = new StockTransferPage("stock_transfer", "Artikel umlagern");
        this.tab_instances.picking = new PickingPage("picking", "Artikel Kommissionieren");
        this.tab_instances.create_sales_order = new CreateSalesOrderPage("create_sales_order", "Auftrag erstellen");
        this.tab_instances.ean_management = new EanManagementPage("ean_management", "EAN verwalten");
    },
    
	add_views: function(page) {
		page.add_view('stock_management', frappe.render_template("stock_management", {}));
	},
    
	load_tab: function(tab_instance) {
		//render new tab content
		const tab_content = tab_instance.render();
		const content_el = document.getElementById("stock-management-content");
		content_el.innerHTML = tab_content;

		tab_instance.init();
		this.current_tab = tab_instance;
	},

	show_view: function(view_name) {
		cur_page.page.page.set_view(view_name);
	}

}

class StockManagementClass {
	constructor(key, label) {
		this.key = key;
		this.label = label;
        this.colors = {
                    'purchase_receipt': "#1976d2",
                    'purchase_receipt_sec': "#64B5F6",
                    'stock_enter': "#43a047",
                    'stock_transfer': "#fb8c00",
                    'picking': "#7B4DFF",
                    'crete_sales_order': "#E53935",
                    'ean_management': "#607d8b",
                }
	}
    
	render() {
		return frappe.render_template(this.key, {});
	}
    
    add_general_event_handlers() {
        //Home Button
        document.getElementById("nav-home").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.home);
        });
        
        //Control scanned values
        this.setup_scanner()
        
    }
    
    //Display Sucess message
    show_success(message, element, callback = null) {
        if (element != "None") {
            const msg = document.getElementById(element);
            msg.textContent = message;
            msg.className = "scan-message success";
            
            setTimeout(() => {
                this.hide_message(element);
                //Go Back to previous Page
                if (callback) {
                    callback();
                }
            }, 3000);
        }
    }
    
    //Display Error message
    show_error(message, element) {
        const msg = document.getElementById(element);
        msg.textContent = message;
        msg.className = "scan-message error";
        
        setTimeout(() => {
            this.hide_message(element);
        }, 3000);
    }
    
    //Hide Success or Error Message
    hide_message(element) {
        const msg = document.getElementById(element);
        msg.textContent = "";
        msg.className = "scan-message";
    }
    
    //Translate Barcode to Item Code
    translate_item_barcode(barcode) {
        return new Promise((resolve, reject) => {
            frappe.call({
                method: 'seg.seg.page.stock_management.stock_management.get_item_code',
                args: {
                    barcode: barcode
                },
                callback: function(response) {
                    resolve(response.message);
                }
            });

        });
    }
    
    get_warehouse_overview(item) {
        return new Promise((resolve, reject) => {
            frappe.call({
                method: 'seg.seg.page.stock_management.stock_management.get_warehouse_overview',
                args: {
                    'item': item
                },
                callback: function(response) {
                    resolve(response.message);
                }
            });
        });
    }
    
    //Provide Scan Inputs
    setup_scanner() {
        var me = this;
        let scan_buffer = "";

        document.addEventListener("keydown", (event) => {

            if (event.key === "Enter") {
                me.handle_scan(scan_buffer);
                scan_buffer = "";
                return;
            }

            if (event.key === "Shift") {
                return;
            }

            scan_buffer += event.key;
        });
    }
    
    create_item_dict(item) {
        return new Promise((resolve, reject) => {
            frappe.call({
                method: 'seg.seg.page.stock_management.stock_management.get_single_item_basic_information',
                args: {
                    'item': item
                },
                callback: function(response) {
                    resolve(response.message);
                }
            });
        });
    }
    
    create_item_dict_by_warehouse(warehouse) {
        return new Promise((resolve, reject) => {
            frappe.call({
                method: 'seg.seg.page.stock_management.stock_management.get_item_information_by_warehouse',
                args: {
                    'warehouse': warehouse
                },
                callback: function(response) {
                    resolve(response.message);
                }
            });

        });
    }
    
    async create_stock_entry(items, entry_type, element, callback = null) {
        const response = await frappe.call({
            method: 'seg.seg.page.stock_management.stock_management.create_stock_entry',
            args: {
                items: items,
                entry_type: entry_type
            }
        });

        if (response.message?.success) {
            this.show_success("Artikel wurde erfolgreich umgelagert.", element, callback);
            return true;
        }

        const error = response.message?.error || "Beim Einlagern ist ein Fehler aufgetreten.";
        this.show_error(error, element);

        return false;
    }
}

class HomePage extends StockManagementClass {
	constructor() {
		super('home', "Home");
	}
    
    //Called when Page is initialized
	init() {
		this.add_event_listeners()
	}
    
    //Called when Page is Shown
	on_show() {
        
	}
    
    //Add Event Listeners
    add_event_listeners() {
        //Open Receipt
		document.getElementById("goods-receipt").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.purchase_receipt);
		});
        
        //Open Stock Enter
		document.getElementById("stock-enter-icon").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.stock_enter);
		});
        
        //Open Stock Transfer
		document.getElementById("stock-transfer").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.stock_transfer);
		});
        
        //Open Picking
		document.getElementById("picking").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.picking);
		});
        
        //Open Sales Order Creation
		document.getElementById("sales-order").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.create_sales_order);
		});
        
        //Open EAN management
		document.getElementById("ean-management").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.ean_management);
		});
    }
}

//Purchase Receipt - Pick Order
class PurchaseReceiptPage extends StockManagementClass {
	constructor(key, label) {
		super(key, label);
        this.orders;
        this.selected_supplier;
	}

	init() {
		this.get_open_orders()
	}

	on_show() {
        this.show_subsections();
        this.add_event_listeners();
        this.create_link_fields();
        this.show_specific_dynamic_content();
	}
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('purchase-receipt-navbar');
        const header_menu_section_content = frappe.render_template("header_menu", {'title': this.label});
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Purchase Order Order Input
        const pruchase_order_input = document.getElementById('purchase-receipt-input');
        const pruchase_order_content = frappe.render_template("purchase_order_input", {'title': this.label});
        pruchase_order_input.innerHTML = pruchase_order_content;
        
        //Show Purchase Order Table
        this.display_orders()
    }
    
    //Add Event Listeners
    add_event_listeners() {
        //Add General Event handlers
        this.add_general_event_handlers()
        
        //Go back to Home <-
		document.getElementById("nav-back").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.home);
		});
        
        //Delete PO Field
        document.getElementById("clear-purchase-order").addEventListener("click", () => {
            this.purchase_order_link_field.set_value("");
            this.purchase_order_link_field.set_focus();
        });
        
        //Delete Supplier Field
        document.getElementById("clear-supplier").addEventListener("click", () => {
        
            this.supplier_link_field.set_value("");
            this.supplier_link_field.set_focus();

        });
        
        //Open Pruchase Order Tab
		document.getElementById("purchase-order-ok-button").addEventListener("click", () => {
            let order = this.purchase_order_link_field.get_value()
            if (order) {
                frappe.stock_management.load_tab(new PurchaseReceiptOrder('purchase_receipt_order', "Wareneingang", order, this));
            } else {
                this.show_error("Bitte Bestellung angeben.", "purchase-order-input-message");
            }
		});
        
        //Fill PO Field with List PO
        this.set_row_handler()
    }
    
    //Show Dynamic Content specific for this Site
    show_specific_dynamic_content() {
        document.getElementById("nav-title").textContent = this.label;
        document.getElementById("purchase-order-ok-button").style.backgroundColor = this.colors.purchase_receipt;
        this.show_dynamic_content()
    }
    
    //Show Dynmic Content for whole Purchase Receipt Classes
    show_dynamic_content() {
        document.getElementById("nav-back").style.backgroundColor = this.colors.purchase_receipt;
        document.getElementById("mobile-navbar").style.backgroundColor = this.colors.purchase_receipt;
    }
    
    get_open_orders(refresh=false) {
        const supplier = this.selected_supplier ?? "";
        const order = document.getElementById("purchase-order-input")?.value ?? "";
        frappe.call({
            'method': 'seg.seg.page.stock_management.stock_management.get_open_orders',
            'args': {
                'supplier': supplier,
                'order': order
            },
            'callback': (response) => {
                this.orders = response.message;
                if (!refresh) {
                    this.on_show();
                } else {
                    this.refresh_order_list()
                }
            }
        });
    }
    
    create_link_fields() {
        //Pruchase Order
        const order_container = document.getElementById("purchase-order-input");

        this.purchase_order_link_field = frappe.ui.form.make_control({
            parent: order_container,
            df: {
                fieldtype: "Link",
                options: "Purchase Order",
                fieldname: "purchase_order",
                get_query: () => {
                    const filters = {
                        'docstatus': 1,
                        'per_received': ["<", 100],
                        'status': ["!=", "Closed"]
                    }
                    
                    if (this.selected_supplier) {
                        filters.supplier = this.selected_supplier
                    }
                    
                    return {
                        filters: filters
                    };
                },
				change: () => {
                    document.activeElement.blur();
				}
            },
            only_input: true
        });

        this.purchase_order_link_field.make();
        this.purchase_order_link_field.refresh();
        
        //Supplier
		const container = document.getElementById("supplier-input");

		this.supplier_link_field = frappe.ui.form.make_control({
			parent: container,
			df: {
				fieldtype: "Link",
				options: "Supplier",
				name: "supplier",
				change: () => {
					this.selected_supplier = this.supplier_link_field.get_value();
                    document.activeElement.blur();
                    this.get_open_orders(true)
				}
			},
			only_input: true
		});
        this.supplier_link_field.make()
		this.supplier_link_field.refresh();
    }
    
    refresh_order_list() {
        this.display_orders()
    }
    
    display_orders() {
        const list_section = document.getElementById('purchase-receipt-list');
        const list_section_content = frappe.render_template("purchase_receipt_list", {'orders': this.orders});
        list_section.innerHTML = list_section_content;
        this.set_row_handler()
    }
    
    set_row_handler() {
        document.querySelectorAll(".order-row").forEach(row => {
            row.addEventListener("click", () => {
                const order = row.dataset.order;
                const target_item = this.orders.find(item => item.name === order);
                this.purchase_order_link_field.set_value(target_item.name)
            });
		});
    }
}

//Purchase Receipt - Show Orders with Items to Receive - Pick Items
class PurchaseReceiptOrder extends PurchaseReceiptPage {
	constructor(key, label, order, parent_this) {
		super(key, label);
        this.order = order;
        this.parent_this = parent_this;
        this.items;
	}

	init() {
        this.get_order_items();
	}

	on_show() {
        this.show_subsections();
        this.show_specific_dynamic_content();
        this.add_event_listeners();
        this.create_link_fields();
	}
    
    //Add Event Listeners
    add_event_listeners() {
        //Add General Event handlers
        this.add_general_event_handlers()
        
        //Go back to Stock Enter Page <-
		document.getElementById("nav-back").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.purchase_receipt);
		});
        
        //Cleare Item
        document.getElementById("clear-article").addEventListener("click", () => {
            this.item_link_field.set_value("");
            this.item_link_field.set_focus();
        });
        
        //Add Quantity
        document.getElementById("qty-plus").addEventListener("click", () => {
            const quantityInput = document.getElementById("quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            quantityInput.value = quantity + 1;
        });
        
        //remove Quantity
        document.getElementById("qty-minus").addEventListener("click", () => {
            const quantityInput = document.getElementById("quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            if (quantity > 1) {
                quantityInput.value = quantity - 1;
            }
        });
        
        //Submit Stock Entry
		document.getElementById("action-button").addEventListener("click", () => {
            this.store_everything(this.order, true);
		});
        
        //Create Stock Entry
		document.getElementById("secondary-action-button").addEventListener("click", () => {
            this.store_everything(this.order, false);
		});
        
        //Open Item Tab
		document.getElementById("ok-button").addEventListener("click", () => {
            if (this.item) {
                const target_item = this.items.find(item => item.item_code === this.item);
                if (target_item) {
                    let qty = document.getElementById("quantity-input").value;
                    frappe.stock_management.load_tab(new PurchaseReceiptItem(this.item, qty, this, this.parent_this));
                } else {
                    this.show_error("Kein Artikel in dieser Bestellung gefunden.", "item-input-message");
                }
            } else {
                this.show_error("Bitte zuerst den Artikel angeben.", "item-input-message");
            }
		});
        
        //Fill Item Field with List Item
        document.querySelectorAll(".item-row").forEach(row => {
            row.addEventListener("click", () => {
                const item_code = row.dataset.item;
                const target_item = this.items.find(item => item.item_code === item_code);
                this.item_link_field.set_value(item_code);
                document.getElementById("quantity-input").value = target_item.content.qty;
            });
		});
    }
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('purchase-receipt-order-navbar');
        const header_menu_section_content = frappe.render_template("header_menu", {'title': this.label});
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Item Input
        const item_input = document.getElementById('purchase-receipt-order-input');
        const item_input_content = frappe.render_template("item_input", {'title': this.label});
        item_input.innerHTML = item_input_content;
        
        //Show Item Table
        const list_section = document.getElementById('purchase-receipt-order-list');
        const list_section_content = frappe.render_template("items_list_without_counter", {'items': this.items});
        list_section.innerHTML = list_section_content;
        
        //Show Bottom Button
        const bottom_button = document.getElementById('purchase-receipt-order-button');
        const bottom_button_content = frappe.render_template("bottom_button");
        bottom_button.innerHTML = bottom_button_content;
        
        //Show Secundary Bottom Button
        const sec_bottom_button = document.getElementById('purchase-receipt-order-sec-button');
        const sec_bottom_button_content = frappe.render_template("bottom_button_sec");
        sec_bottom_button.innerHTML = sec_bottom_button_content;
    }
    
    show_specific_dynamic_content() {
        document.getElementById("ok-button").style.backgroundColor = this.colors.purchase_receipt;
        document.getElementById("action-button").textContent = "Alle Positionen einlagern";
        document.getElementById("action-button").style.backgroundColor = this.colors.purchase_receipt;
        document.getElementById("secondary-action-button").textContent = "Alle Positionen mit manuellen Frachtkosten einlagern";
        document.getElementById("secondary-action-button").style.backgroundColor = this.colors.purchase_receipt_sec;
        document.getElementById("nav-title").textContent = this.order;
        this.show_dynamic_content()
    }
    
    get_order_items() {
        if (this.order) {
            frappe.call({
                'method': 'seg.seg.page.stock_management.stock_management.get_order_items',
                'args': {
                    'order': this.order
                },
                'callback': (response) => {
                    this.items = response.message;
                    this.on_show();
                }
            });
        }
    }
    
    store_everything(order, submit) {
        frappe.call({
            'method': 'seg.seg.page.stock_management.stock_management.store_everything',
            'args': {
                'order': order,
                'submit': submit
            },
            'callback': (response) => {
                if (response.message) {
                    if (response.message.success) {
                        this.show_success(response.message.message, "button-message");
                    }
                } else {
                    this.show_error("Beim einlagern ist ein Fehler aufgetreten.", "button-message");
                }
            }
        });
    }
    
    create_link_fields() {
        //Item
        const item_container = document.getElementById("article-input");

        this.item_link_field = frappe.ui.form.make_control({
            parent: item_container,
            df: {
                fieldtype: "Link",
                options: "Item",
                fieldname: "item",
                get_query: () => {
                    let po_items = this.items.map(item => item.item_code);
                    return {
                        filters: {
                            name: ["in", po_items]
                        }
                    };
                },
				change: () => {
                    document.activeElement.blur();
                    this.item = this.item_link_field.get_value();
				}
            },
            only_input: true
        });

        this.item_link_field.make();
        this.item_link_field.refresh();
    }
    
    //Handle Scan Input
    async handle_scan(scan_buffer) {
        if (/^\d+$/.test(scan_buffer)) {
            this.item_dict;
            this.item_dict = await this.translate_item_barcode(scan_buffer);
            if (this.item_dict) {
                this.item_link_field.set_value(this.item_dict[0].item_code);
                //Set Quantity
                const target_item = this.items.find(item => item.item_code === this.item_dict[0].item_code);
                if (target_item) {
                    document.getElementById("quantity-input").value = target_item.content.qty;
                }
            } else {
                this.show_error("Artikel konnte nicht gefunden werden.", "item-input-message");
            }
        } else {
            this.show_error("Artikel konnte nicht gefunden werden.", "item-input-message");
        }
    }
}

//Purchase Receipt - Show Warehouse to Stock Items
class PurchaseReceiptItem extends PurchaseReceiptOrder {
	constructor(item, qty, parent_this, grandparent_this) {
		super('stock_enter_item', "Zielplatz");
        this.item = item;
        this.starting_qty = qty;
        this.item_dict;
        this.entry_warehouse;
        this.warehouse;
        this.parent_this = parent_this;
        this.grandparent_this = grandparent_this;
	}

	init() {
        this.get_item_and_warehouse_information(this.item);
	}

	on_show() {
        this.show_subsections();
        this.show_specific_dynamic_content();
        this.add_event_listeners();
        this.create_link_fields();
	}
    
    //Add Event Listeners
    add_event_listeners() {
        //Add General Event handlers
        this.add_general_event_handlers()
        
        //Go back to Stock Enter Page <-
		document.getElementById("nav-back").addEventListener("click", () => {
            frappe.stock_management.load_tab(new PurchaseReceiptOrder('purchase_receipt_order', "Wareneingang", this.parent_this.order, this.grandparent_this));
		});
        
        //Cleare Warehouse
        document.getElementById("clear-warehouse").addEventListener("click", () => {
            const warehouseInput = document.getElementById("warehouse-input");

            this.wh_link_field.set_value("");
            this.wh_link_field.set_focus();
        });
        
        //Add Quantity
        document.getElementById("wh-qty-plus").addEventListener("click", () => {
            const quantityInput = document.getElementById("wh-quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            quantityInput.value = quantity + 1;
        });
        
        //Remove Quantity
        document.getElementById("wh-qty-minus").addEventListener("click", () => {
            const quantityInput = document.getElementById("wh-quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            if (quantity > 1) {
                quantityInput.value = quantity - 1;
            }
        });
        
        //Submit Stock Entry
		document.getElementById("wh-ok-button").addEventListener("click", () => {
            if (this.warehouse) {
                const quantity = document.getElementById("wh-quantity-input").value;
                this.create_stock_entry(this.item, this.warehouse, quantity, this.parent_this.order, true);
            } else {
                this.show_error("Bitte zuerst den Lagerplatz wählen.", "wh-message");
            }
		});
        
        //Create Stock Entry
		document.getElementById("action-button").addEventListener("click", () => {
            if (this.warehouse) {
                const quantity = document.getElementById("wh-quantity-input").value;
                this.create_stock_entry(this.item, this.warehouse, quantity, this.parent_this.order);
            } else {
                this.show_error("Bitte zuerst den Lagerplatz wählen.", "wh-message");
            }
		});
        
        document.querySelectorAll(".item-row").forEach(row => {
            row.addEventListener("click", () => {
                document.getElementById("wh-quantity-input").value = this.item_dict[0].content.qty;
            });
		});
    }
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('stock-enter-item-navbar');
        const header_menu_section_content = frappe.render_template("header_menu", {'title': this.label});
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Item Input
        const item_input = document.getElementById('stock-enter-item-input');
        const item_input_content = frappe.render_template("warehouse_input", {'title': this.label});
        item_input.innerHTML = item_input_content;
        
        //Show Single Item Table
        const list_section = document.getElementById('stock-enter-item-list');
        const list_section_content = frappe.render_template("items_list_without_counter", {'items': this.item_dict});
        list_section.innerHTML = list_section_content;
        
        //Show Warehouse Overview
        this.warehouses;
        this.get_item_warehouses(this.item)
        
        //Show Bottom Button
        const bottom_button = document.getElementById('stock-enter-item-button');
        const bottom_button_content = frappe.render_template("bottom_button");
        bottom_button.innerHTML = bottom_button_content;
    }
    
    show_specific_dynamic_content() {
        document.getElementById("wh-ok-button").style.backgroundColor = this.colors.purchase_receipt;
        document.getElementById("wh-quantity-input").value = this.starting_qty;
        document.getElementById("warehouse-input").value = this.default_warehouse;
        document.getElementById("nav-title").textContent = this.label;
        document.getElementById("action-button").textContent = "Einlagerung mit manuellen Frachtkosten";
        document.getElementById("action-button").style.backgroundColor = this.colors.purchase_receipt_sec;
        this.show_dynamic_content()
    }
    
    get_item_and_warehouse_information(item) {
        if (item) {
            frappe.call({
                'method': 'seg.seg.page.stock_management.stock_management.get_order_items',
                'args': {
                    'item': this.item,
                    'order': this.parent_this.order
                },
                'callback': (response) => {
                    this.item_dict = response.message;
                    this.get_entry_warehouse()
                }
            });
        }
    }
    
    async get_item_warehouses(item) {
        if (item) {
            this.warehouses = await this.get_warehouse_overview(item);
            const warehouse_overview = document.getElementById('stock-enter-item-wh-overview');
            const warehouse_overview_content = frappe.render_template("warehouse_overview", {'warehouses': this.warehouses});
            warehouse_overview.innerHTML = warehouse_overview_content;
        }
    }
    
    create_stock_entry(item, warehouse, qty, order, submit=false) {
        frappe.call({
            'method': 'seg.seg.page.stock_management.stock_management.create_single_receipt',
            'args': {
                'item_code': item,
                'target_warehouse': warehouse,
                'qty': qty,
                'order': order,
                'submit': submit
            },
            'callback': (response) => {
                if (response.message) {
                    if (response.message.success) {
                        this.show_success(response.message.message, "wh-message", () => {frappe.stock_management.load_tab(new PurchaseReceiptOrder('purchase_receipt_order', "Wareneingang", this.parent_this.order, this.grandparent_this))});
                    } else {
                        this.show_error(response.message.error, "wh-message");
                    }
                } else {
                    this.show_error("Beim einlagern ist ein Fehler aufgetreten.", "wh-message");
                }
            }
        });
    }
    
    get_entry_warehouse() {
        frappe.call({
            'method': 'seg.seg.page.stock_management.stock_management.get_entry_warehouse',
            'args': {
                //no args yet
            },
            'callback': (response) => {
                if (response.message) {
                    this.entry_warehouse = response.message;
                    this.on_show();
                }
            }
        });
    }
    
    create_link_fields() {
        //From Warehouse
        const wh_container = document.getElementById("warehouse-input");

        this.wh_link_field = frappe.ui.form.make_control({
            parent: wh_container,
            df: {
                fieldtype: "Link",
                options: "Warehouse",
                fieldname: "warehouse",
                get_query: () => ({
                    filters: {
                        is_group: 0
                    }
                }),
				change: () => {
                    document.activeElement.blur();
                    //Save Entered Warehouse
                    this.warehouse = this.wh_link_field.get_value();
				}
            },
            only_input: true
        });
        
        this.wh_link_field.make();
        this.wh_link_field.refresh();
        this.wh_link_field.set_value(this.entry_warehouse);
    }
    
    //Handle Scan Input
    async handle_scan(scan_buffer) {
        let warehouse = scan_buffer + " - SEG";
        this.wh_link_field.set_value(warehouse);
    }
}

//Stock Enter - Pick Item
class StockEnterPage extends StockManagementClass {
	constructor(key, label) {
		super(key, label);
        this.items;
        this.stocked_items;
	}

	init() {
        this.get_entry_warehouse_items();
	}

	on_show() {
        this.show_subsections();
        this.show_specific_dynamic_content();
        this.add_event_listeners();
        this.create_link_fields();
	}
    
    //Add Event Listeners
    add_event_listeners() {
        //Add General Event handlers
        this.add_general_event_handlers()
        
        //Go back to Home <-
		document.getElementById("nav-back").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.home);
		});
        
        //Delete Item Field
        document.getElementById("clear-article").addEventListener("click", () => {
            this.item_link_field.set_value("");
            this.item_link_field.set_focus();
        });
        
        //Add Quantity
        document.getElementById("qty-plus").addEventListener("click", () => {
            const quantityInput = document.getElementById("quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            quantityInput.value = quantity + 1;
        });
        
        //remove Quantity
        document.getElementById("qty-minus").addEventListener("click", () => {
            const quantityInput = document.getElementById("quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            if (quantity > 1) {
                quantityInput.value = quantity - 1;
            }
        });
        
        //Open Item Tab
		document.getElementById("ok-button").addEventListener("click", () => {
            if (this.item) {
                const target_item = this.items.find(item => item.item_code === this.item);
                if (target_item) {
                    let qty = document.getElementById("quantity-input").value;
                    frappe.stock_management.load_tab(new StockEnterItem('stock_enter_item', "Zielplatz", this.item, qty, this));
                } else {
                    this.show_error("Kein Artikel im Wareneingangslager gefunden.", "item-input-message");
                }
            } else {
                this.show_error("Bitte zuerst den Artikel angeben.", "item-input-message");
            }
        });
        
        //Fill Item Field with List Item
        document.querySelectorAll(".item-row").forEach(row => {
            row.addEventListener("click", () => {
                const item_code = row.dataset.item;
                const target_item = this.items.find(item => item.item_code === item_code);
                this.item_link_field.set_value(item_code);
                document.getElementById("quantity-input").value = target_item.content.qty;
            });
		});
    }
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('stock-enter-navbar');
        const header_menu_section_content = frappe.render_template("header_menu", {'title': this.label});
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Item Input
        const item_input = document.getElementById('stock-enter-input');
        const item_input_content = frappe.render_template("item_input", {'title': this.label});
        item_input.innerHTML = item_input_content;
        
        //Show Item Table
        const list_section = document.getElementById('stock-enter-list');
        const list_section_content = frappe.render_template("items_list_without_counter", {'items': this.items});
        list_section.innerHTML = list_section_content;
    }
    
    async get_entry_warehouse_items() {
        this.items = await this.create_item_dict_by_warehouse("entry_warehouse");
        this.on_show();
    }
    
    show_specific_dynamic_content() {
        document.getElementById("ok-button").style.backgroundColor = this.colors.stock_enter;
        this.show_dynamic_content()
    }
    
    show_dynamic_content() {
        document.getElementById("nav-title").textContent = this.label;
        document.getElementById("nav-back").style.backgroundColor = this.colors.stock_enter;
        document.getElementById("mobile-navbar").style.backgroundColor = this.colors.stock_enter;
    }
    
    create_link_fields() {
        //Item
        const item_container = document.getElementById("article-input");

        this.item_link_field = frappe.ui.form.make_control({
            parent: item_container,
            df: {
                fieldtype: "Link",
                options: "Item",
                fieldname: "item",
                get_query: () => {
                    return {
                        query: "seg.seg.page.stock_management.stock_management.filter_items_for_entry_wh",
                        filters: {
                            customer: this.selected_customer
                        }
                    };
                },
				change: () => {
                    document.activeElement.blur();
                    this.item = this.item_link_field.get_value();
				}
            },
            only_input: true
        });

        this.item_link_field.make();
        this.item_link_field.refresh();
    }
    
    async handle_scan(scan_buffer) {
        if (/^\d+$/.test(scan_buffer)) {
            this.item_dict;
            this.item_dict = await this.translate_item_barcode(scan_buffer);
            if (this.item_dict) {
                this.item_link_field.set_value(this.item_dict[0].item_code);
                const target_item = this.items.find(item => item.item_code === this.item_dict[0].item_code);
                document.getElementById("quantity-input").value = target_item.content.qty;
            } else {
                this.show_error("Artikel konnte nicht gefunden werden.", "item-input-message");
            }
        } else {
            this.show_error("Artikel konnte nicht gefunden werden.", "item-input-message");
        }
    }
}

//Stock Enter - Pick To Warehouse
class StockEnterItem extends StockEnterPage {
	constructor(key, label, item, qty, parent_this) {
		super(key, label);
        this.item = item;
        this.starting_qty = qty;
        this.item_dict;
        this.parent_this = parent_this;
        this.warehouse;
	}

	init() {
        this.get_item_information(this.item);
	}

	on_show() {
        this.show_subsections();
        this.show_specific_dynamic_content();
        this.add_event_listeners();
        this.create_link_fields();
	}
    
    //Add Event Listeners
    add_event_listeners() {
        //Add General Event handlers
        this.add_general_event_handlers()
        
        //Go back to Stock Enter Page <-
		document.getElementById("nav-back").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.stock_enter);
		});
        
        //Cleare Warehouse
        document.getElementById("clear-warehouse").addEventListener("click", () => {
            this.wh_link_field.set_value("");
            this.wh_link_field.set_focus();
        });
        
        //Add Quantity
        document.getElementById("wh-qty-plus").addEventListener("click", () => {
            const quantityInput = document.getElementById("wh-quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            quantityInput.value = quantity + 1;
        });
        
        //Remove Quantity
        document.getElementById("wh-qty-minus").addEventListener("click", () => {
            const quantityInput = document.getElementById("wh-quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            if (quantity > 1) {
                quantityInput.value = quantity - 1;
            }
        });
        
        //Create Stock Entry
		document.getElementById("wh-ok-button").addEventListener("click", () => {
            const quantity = Number(document.getElementById("wh-quantity-input").value);
            if (this.warehouse) {
                frappe.call({
                    'method': 'seg.seg.page.stock_management.stock_management.get_entry_warehouse',
                    'args': {
                        //no args yet
                    },
                    'callback': (response) => {
                        if (response.message) {
                            let item = [{'item_code': this.item_dict[0]["item_code"], 'qty': quantity, 'from_warehouse': response.message, 'to_warehouse': this.warehouse}]
                            this.create_stock_entry(item, "Material Transfer", "wh-message", () => {frappe.stock_management.load_tab(frappe.stock_management.tab_instances.stock_enter)})
                        } else {
                            this.show_error("Es ist ein Fehler beim abrufen der Lager aufgetreten, bitte die SEG Einstellungen prüfen.", "wh-message");
                        }
                    }
                });
            } else {
                this.show_error("Bitte Zielplatz angeben.", "wh-message");
            }
		});
    }
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('stock-enter-item-navbar');
        const header_menu_section_content = frappe.render_template("header_menu", {'title': this.label});
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Warehouse Input
        const item_input = document.getElementById('stock-enter-item-input');
        const item_input_content = frappe.render_template("warehouse_input", {'title': this.label});
        item_input.innerHTML = item_input_content;
        
        //Show Single Item Table
        const list_section = document.getElementById('stock-enter-item-list');
        const list_section_content = frappe.render_template("stock_enter_item_list", {'items': this.item_dict});
        list_section.innerHTML = list_section_content;
        
        //Show Warehouse Overview
        this.warehouses;
        this.get_item_warehouses(this.item)
    }
    
    show_specific_dynamic_content() {
        document.getElementById("wh-ok-button").style.backgroundColor = this.colors.stock_enter;
        document.getElementById("wh-quantity-input").value = this.starting_qty;
        this.show_dynamic_content()
    }
    
    get_item_information(item) {
        if (item) {
            frappe.call({
                'method': 'seg.seg.page.stock_management.stock_management.get_single_item_information',
                'args': {
                    'item': this.item
                },
                'callback': (response) => {
                    this.item_dict = response.message;
                    this.on_show();
                }
            });
        }
    }
    
    get_item_warehouses(item) {
        if (item) {
            frappe.call({
                'method': 'seg.seg.page.stock_management.stock_management.get_warehouse_overview',
                'args': {
                    'item': item
                },
                'callback': (response) => {
                    this.warehouses = response.message;
                    const warehouse_overview = document.getElementById('stock-enter-item-wh-overview');
                    const warehouse_overview_content = frappe.render_template("warehouse_overview", {'warehouses': this.warehouses});
                    warehouse_overview.innerHTML = warehouse_overview_content;
                }
            });
        }
    }
    
    //Create Link Fields
    create_link_fields() {
        //Item
        const wh_container = document.getElementById("warehouse-input");

        this.wh_link_field = frappe.ui.form.make_control({
            parent: wh_container,
            df: {
                fieldtype: "Link",
                options: "Warehouse",
                fieldname: "warehouse",
                get_query: () => ({
                    filters: {
                        is_group: 0
                    }
                }),
				change: () => {
                    document.activeElement.blur();
                    this.warehouse = this.wh_link_field.get_value();
				}
            },
            only_input: true
        });

        this.wh_link_field.make();
        this.wh_link_field.refresh();
    }
    
    async handle_scan(scan_buffer) {
        let warehouse = scan_buffer + " - SEG";
        this.wh_link_field.set_value(warehouse);
    }
}

//Stock Transfer
class StockTransferPage extends StockManagementClass {
	constructor(key, label) {
		super(key, label);
        this.warehouses;
        this.item_warehouses;
	}

	init() {
		this.on_show()
	}

	on_show() {
        this.show_subsections();
        this.show_dynamic_content();
        this.add_event_listeners();
        this.create_link_fields();
	}
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('stock-transfer-navbar');
        const header_menu_section_content = frappe.render_template("header_menu", {'title': this.label});
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Stock Transfer Input
        const stock_transfer_input = document.getElementById('stock-transfer-input');
        const stock_transfer_content = frappe.render_template("stock_transfer_input", {'title': this.label});
        stock_transfer_input.innerHTML = stock_transfer_content;
        
        //Show Material Receipt Button
        const material_receipt_button = document.getElementById('stock-transfer-button');
        const material_receipt_button_content = frappe.render_template("bottom_button");
        material_receipt_button.innerHTML = material_receipt_button_content;
        
        //Show Material Issue Button
        const material_issue_button = document.getElementById('stock-transfer-sec-button');
        const material_issue_content = frappe.render_template("bottom_button_sec");
        material_issue_button.innerHTML = material_issue_content;
    }
    
    //Add Event Listeners
    add_event_listeners() {
        //Add General Event handlers
        this.add_general_event_handlers()
        
        //Go back to Home <-
		document.getElementById("nav-back").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.home);
		});
        
        // Delete From Warehouse
        document.getElementById("clear-from-warehouse").addEventListener("click", () => {

            this.from_wh_link_field.set_value("");
            this.from_wh_link_field.set_focus();

        });


        // Delete To Warehouse
        document.getElementById("clear-to-warehouse").addEventListener("click", () => {

            this.to_wh_link_field.set_value("");
            this.to_wh_link_field.set_focus();

        });


        // Delete Item
        document.getElementById("clear-transfer-article").addEventListener("click", () => {

            this.item_link_field.set_value("");
            this.item_link_field.set_focus();

        });
        
        //Add Quantity
        document.getElementById("transfer-qty-plus").addEventListener("click", () => {
            const quantityInput = document.getElementById("transfer-quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            quantityInput.value = quantity + 1;
        });
        
        //remove Quantity
        document.getElementById("transfer-qty-minus").addEventListener("click", () => {
            const quantityInput = document.getElementById("transfer-quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            if (quantity > 1) {
                quantityInput.value = quantity - 1;
            }
        });
        
        //Restock Item
		document.getElementById("transfer-ok-button").addEventListener("click", () => {
            let qty = document.getElementById("transfer-quantity-input").value;
            if ((!this.item) || (!this.from_warehouse) || (!this.to_warehouse)) {
                this.show_error("Bitte zuerst alle Felder befüllen.", "transfer-message")
            } else {
                //Check if Item is on Stock in selected Warehouse
                const target = this.warehouses.item_warehouses.find(warehouse => warehouse.warehouse === this.from_warehouse);
                if (target) {
                    if (qty > target.qty) {
                        this.show_error("Menge nicht an Lagerplatz verfügbar.", "transfer-message");
                    } else {
                        //Prepare Items
                        let items = [{'item_code': this.item, 'qty': qty, 'from_warehouse': this.from_warehouse, 'to_warehouse': this.to_warehouse}]
                        //Create Stock Entry
                        this.create_stock_entry(items, "Material Transfer", "transfer-message");
                        this.item_link_field.set_value("");
                        this.from_wh_link_field.set_value("");
                        this.to_wh_link_field.set_value("");
                    }
                } else {
                    this.show_error("Artikel nicht an Lagerplatz verfügbar.", "transfer-message");
                }
            }
		});
        
        //Material Receipt
		document.getElementById("action-button").addEventListener("click", () => {
            let qty = document.getElementById("transfer-quantity-input").value;
            if ((!this.item) || (this.from_warehouse) || (!this.to_warehouse)) {
                this.show_error("Bitte Zielplatz und Artikel angeben.", "transfer-message")
            } else {
                //Prepare Items
                let items = [{'item_code': this.item, 'qty': qty, 'from_warehouse': null, 'to_warehouse': this.to_warehouse}]
                //Create Stock Entry
                this.create_stock_entry(items, "Material Receipt", "transfer-message");
                this.item_link_field.set_value("");
                this.from_wh_link_field.set_value("");
                this.to_wh_link_field.set_value("");
            }
		});
        
        //Material Issue
		document.getElementById("secondary-action-button").addEventListener("click", () => {
            let qty = document.getElementById("transfer-quantity-input").value;
            if ((!this.item) || (!this.from_warehouse) || (this.to_warehouse)) {
                this.show_error("Bitte Ausgangslager und Artikel angeben.", "transfer-message")
            } else {
                //Check if Item is on Stock in selected Warehouse
                const target = this.warehouses.item_warehouses.find(warehouse => warehouse.warehouse === this.from_warehouse);
                if (target) {
                    if (qty > target.qty) {
                        this.show_error("Menge nicht an Lagerplatz verfügbar.", "transfer-message");
                    } else {
                        //Prepare Items
                        let items = [{'item_code': this.item, 'qty': qty, 'from_warehouse': this.from_warehouse, 'to_warehouse': null}]
                        //Create Stock Entry
                        this.create_stock_entry(items, "Material Issue", "transfer-message");
                        this.item_link_field.set_value("");
                        this.from_wh_link_field.set_value("");
                        this.to_wh_link_field.set_value("");
                    }
                } else {
                    this.show_error("Artikel nicht an Lagerplatz verfügbar.", "transfer-message");
                }
            }
		});
    }
    
    //Show Dynamic Content
    show_dynamic_content() {
        document.getElementById("nav-title").textContent = this.label;
        document.getElementById("transfer-ok-button").style.backgroundColor = this.colors.stock_transfer;
        document.getElementById("nav-back").style.backgroundColor = this.colors.stock_transfer;
        document.getElementById("mobile-navbar").style.backgroundColor = this.colors.stock_transfer;
        document.getElementById("action-button").style.backgroundColor = this.colors.stock_transfer;
        document.getElementById("action-button").textContent = "Option: Material einbuchen";
        document.getElementById("secondary-action-button").style.backgroundColor = this.colors.stock_transfer;
        document.getElementById("secondary-action-button").textContent = "Option: Material ausbuchen";
    }
    
    async display_items_and_warehouses() {
        const warehouse_overview = document.getElementById("stock-transfer-wh-overview");
        if (this.item) {
            //Get Item Dict
            this.item_dict = await this.create_item_dict(this.item);
            //Get Warehouse Information
            this.warehouses = await this.get_warehouse_overview(this.item_dict[0].item_code);
            warehouse_overview.style.display = "";
        } else {
            //Remove Information
            this.item_dict = []
            this.warehouses = []
            warehouse_overview.style.display = "none";
        }
        //Show Item Table
        const list_section = document.getElementById('stock-transfer-list');
        const list_section_content = frappe.render_template("item_list_without_qty", {'items': this.item_dict});
        list_section.innerHTML = list_section_content;
        
        //Show Warehouse Information
        const warehouse_overview_content = frappe.render_template("warehouse_overview", {'warehouses': this.warehouses});
        warehouse_overview.innerHTML = warehouse_overview_content;
    }
    
    //Check if an Item or Warehouse has been scanned and set value to the right field
    async handle_scan(scan_buffer) {
        if (/^\d+$/.test(scan_buffer)) {
            this.item_dict;
            this.item_dict = await this.translate_item_barcode(scan_buffer);
            if (this.item_dict) {
                this.item_link_field.set_value(this.item_dict[0].item_code);
            } else {
                this.show_error("Artikel konnte nicht gefunden werden.", "transfer-message");
            }
        } else {
            let warehouse = scan_buffer + " - SEG"
            if (!this.from_wh_link_field.get_value()) {
                this.from_wh_link_field.set_value(warehouse);
            } else {
                this.to_wh_link_field.set_value(warehouse);
            }
        }
    }
    
    create_link_fields() {
        //Item
        const item_container = document.getElementById("transfer-article-input");

        this.item_link_field = frappe.ui.form.make_control({
            parent: item_container,
            df: {
                fieldtype: "Link",
                options: "Item",
                fieldname: "item",
                get_query: () => {
                    return {
                        filters: {
                            has_variants: 0
                        }
                    };
                },
				change: () => {
                    document.activeElement.blur();
                    this.item = this.item_link_field.get_value();
                    //Show Items and Warehouses when Item has been scanned
                    this.display_items_and_warehouses()
                    this.save_item_warehouses(this.item);
				}
            },
            only_input: true
        });

        this.item_link_field.make();
        this.item_link_field.refresh();
        
        //From Warehouse
        const from_wh_container = document.getElementById("from-warehouse-input");

        this.from_wh_link_field = frappe.ui.form.make_control({
            parent: from_wh_container,
            df: {
                fieldtype: "Link",
                options: "Warehouse",
                fieldname: "from_warehouse",
                get_query: () => ({
                    
                    filters: {
                        is_group: 0,
                        name: ["in", this.item_warehouses || []]
                    }
                }),
				change: () => {
                    document.activeElement.blur();
                    //Show All Items on Warehouse, when Warehouse has been selected first
                    this.from_warehouse = this.from_wh_link_field.get_value();
                    if (!this.item) {
                        this.display_items_by_warehouse(this.from_warehouse);
                    }
                    
				}
            },
            only_input: true
        });

        this.from_wh_link_field.make();
        this.from_wh_link_field.refresh();
        
        //To Warehouse
        const to_wh_container = document.getElementById("to-warehouse-input");

        this.to_wh_link_field = frappe.ui.form.make_control({
            parent: to_wh_container,
            df: {
                fieldtype: "Link",
                options: "Warehouse",
                fieldname: "to_warehouse",
                get_query: () => ({
                    filters: {
                        is_group: 0
                    }
                }),
				change: () => {
                    document.activeElement.blur();
                    this.to_warehouse = this.to_wh_link_field.get_value();
				}
            },
            only_input: true
        });

        this.to_wh_link_field.make();
        this.to_wh_link_field.refresh();
    }
    
    async display_items_by_warehouse(warehouse) {
        if (warehouse) {
            this.item_dict = await this.create_item_dict_by_warehouse(warehouse);
        } else {
            this.item_dict = []
        }
        //Show Item Table
        const list_section = document.getElementById('stock-transfer-list');
        const list_section_content = frappe.render_template("items_list_without_counter", {'items': this.item_dict});
        list_section.innerHTML = list_section_content;
        
        //Add Event Handler Fill Item Field with List Item
        document.querySelectorAll(".item-row").forEach(row => {
            row.addEventListener("click", () => {
                const item_element = row.dataset.item;
                this.item_link_field.set_value(item_element);
            });
		});
    }
    
    save_item_warehouses(item) {
        if (item) {
            frappe.call({
                method: 'seg.seg.page.stock_management.stock_management.get_filter_warehouses',
                args: {
                    'item': item
                },
                callback: (response) => {
                    if (response.message) {
                        this.item_warehouses = response.message;
                    }
                }
            });
        } else {
            this.item_warehouses = [];
        }
    }
}

//Picking Page
class PickingPage extends StockManagementClass {
	constructor(key, label) {
		super(key, label);
        this.picking_lists;
        this.selected_customer;
        this.selected_picking_list;
	}

	init() {
        this.selected_customer = "";
        this.selected_picking_list = "";
		this.get_open_picking_lists();
	}

	on_show() {
        this.show_subsections();
        this.add_event_listeners();
        this.create_link_fields();
        this.show_specific_dynamic_content();
	}
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('picking-navbar');
        const header_menu_section_content = frappe.render_template("header_menu", {'title': this.label});
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Picking Input
        const picking_input = document.getElementById('picking-input');
        const picking_content = frappe.render_template("picking_input", {'title': this.label});
        picking_input.innerHTML = picking_content;
        
        //Show Picking List Table
        this.display_picking_lists()
    }
    
    //Add Event Listeners
    add_event_listeners(refresh=false) {
        if (!refresh) {
            //Add General Event handlers
            this.add_general_event_handlers()
            
            //Go back to Home <-
            document.getElementById("nav-back").addEventListener("click", () => {
                frappe.stock_management.load_tab(frappe.stock_management.tab_instances.home);
            });
            
            //Delete Picking List Field
            document.getElementById("clear-picking-list").addEventListener("click", () => {
                this.picking_list_link_field.set_value("");
                this.picking_list_link_field.set_focus();
            });
            
            //Delete Supplier Field
            document.getElementById("clear-customer").addEventListener("click", () => {
            
                this.customer_link_field.set_value("");
                this.customer_link_field.set_focus();

            });
            
            //Open Picking List Tab
            document.getElementById("picking-list-ok-button").addEventListener("click", () => {
                let picking_list = this.selected_picking_list ?? "";
                if (picking_list) {
                    this.mark_picking_list(picking_list);
                    frappe.stock_management.load_tab(new PickingList('picking_list', "Artikel Kommissionieren", picking_list, this));
                } else {
                    this.show_error("Bitte einen Rüstschein wählen", "picking-message");
                }
            });
        }
        
        //Fill Picking List Field with List Item
        document.querySelectorAll(".order-row").forEach(row => {
            row.addEventListener("click", () => {
                const picking_list = row.dataset.list;
                this.picking_list_link_field.set_value(picking_list);
            });
		});
    }
    
    //Show Dynamic Content specific for this Site
    show_specific_dynamic_content() {
        document.getElementById("picking-list-ok-button").style.backgroundColor = this.colors.picking;
        document.getElementById("nav-title").textContent = this.label;
        this.show_dynamic_content()
    }
    
    //Show Dynmic Content for whole Purchase Receipt Classes
    show_dynamic_content() {
        document.getElementById("nav-back").style.backgroundColor = this.colors.picking;
        document.getElementById("mobile-navbar").style.backgroundColor = this.colors.picking;
    }
    
    get_open_picking_lists(refresh=false) {
        const customer = this.selected_customer ?? "";
        const picking_list = this.selected_picking_list ?? "";
        
        frappe.call({
            'method': 'seg.seg.page.stock_management.stock_management.get_open_picking_lists',
            'args': {
                'customer': customer,
                'picking_list': picking_list
            },
            'callback': (response) => {
                this.picking_lists = response.message;
                if (!refresh) {
                    this.on_show();
                } else {
                    this.refresh_picking_list_list()
                }
            }
        });
    }
    
    create_link_fields() {
        //Picking List
        const picking_list_container = document.getElementById("picking-list-input");

        this.picking_list_link_field = frappe.ui.form.make_control({
            parent: picking_list_container,
            df: {
                fieldtype: "Link",
                options: "Picking List",
                fieldname: "picking_list",
                
                get_query: () => {
                    const filters = {
                        'docstatus': 1,
                        'picking_status': "Open"
                    }
                    
                    if (this.selected_customer) {
                        filters.customer = this.selected_customer
                    }
                    
                    return {
                        filters: filters
                    };
                },
                
				change: () => {
                    this.selected_picking_list = this.picking_list_link_field.get_value();
                    document.activeElement.blur();
                    this.get_open_picking_lists(true)
				}
            },
            only_input: true
        });

        this.picking_list_link_field.make();
        this.picking_list_link_field.refresh();
        
        //Customer
		const customer_container = document.getElementById("customer-input");

		this.customer_link_field = frappe.ui.form.make_control({
			parent: customer_container,
			df: {
				fieldtype: "Link",
				options: "Customer",
				name: "customer",
				change: () => {
					this.selected_customer = this.customer_link_field.get_value();
                    document.activeElement.blur();
                    this.get_open_picking_lists(true)
				}
			},
			only_input: true
		});
        this.customer_link_field.make()
		this.customer_link_field.refresh();
    }
    
    refresh_picking_list_list() {
        this.display_picking_lists()
        this.add_event_listeners(true);
    }
    
    display_picking_lists() {
        const list_section = document.getElementById('picking-list');
        const list_section_content = frappe.render_template("picking_list_list", {'picking_lists': this.picking_lists});
        list_section.innerHTML = list_section_content;
        if (this.selected_picking_list) {
            let pl_info = false;
            //Display Custom Label Info
            if (this.picking_lists.open_picking_lists.length > 0) {
                pl_info = this.picking_lists.open_picking_lists[0].custom_labels_text;
            } else if (this.picking_lists.open_picking_lists.length > 0) {
                pl_info = this.picking_lists.saved_picking_lists[0].custom_labels_text;
            }
            if (pl_info) {
                const info_section = document.getElementById('picking-info');
                const info_section_content = frappe.render_template("picking_info", {'info': pl_info});
                info_section.innerHTML = info_section_content;
            }
        } else {
            const info_section = document.getElementById('picking-info');
            info_section.innerHTML = "";
        }
    }
    
    mark_picking_list(picking_list) {
        frappe.call({
            'method': 'seg.seg.page.stock_management.stock_management.mark_picking_list',
            'args': {
                'picking_list': picking_list,
                'user': frappe.session.user
            }
        });
    }
}

//Picking List - Show Items to pick
class PickingList extends PickingPage {
	constructor(key, label, picking_list, parent_this) {
		super(key, label);
        this.picking_list = picking_list;
        this.parent_this = parent_this;
        this.items;
        this.picking_list_info;
	}

	init() {
        if (!this.items) {
            this.get_picking_list_items();
        } else {
            this.on_show();
        }
	}

	on_show() {
        this.show_subsections();
        this.show_specific_dynamic_content();
        this.add_event_listeners();
        this.create_link_fields();
	}
    
    //Add Event Listeners
    add_event_listeners() {
        //Add General Event handlers
        this.add_general_event_handlers()
        
        //Go back to Picking Page <-
		document.getElementById("nav-back").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.picking);
		});
        
        //Cleare Item
        document.getElementById("clear-article").addEventListener("click", () => {
            const warehouseInput = document.getElementById("article-input");

            warehouseInput.value = "";
            warehouseInput.focus();
        });
        
        //Add Quantity
        document.getElementById("qty-plus").addEventListener("click", () => {
            const quantityInput = document.getElementById("quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            quantityInput.value = quantity + 1;
        });
        
        //remove Quantity
        document.getElementById("qty-minus").addEventListener("click", () => {
            const quantityInput = document.getElementById("quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            if (quantity > 1) {
                quantityInput.value = quantity - 1;
            }
        });
        
        //Create Delivery Note
		document.getElementById("action-button").addEventListener("click", () => {
            this.create_delivery_note();
		});
        
        //Open Item Tab
		document.getElementById("ok-button").addEventListener("click", () => {
            if (this.item) {
                let qty = document.getElementById("quantity-input").value;
                frappe.stock_management.tab_instances.picking_list = this;
                frappe.stock_management.load_tab(new PickingListItem(this.item, qty, this, this.parent_this));
            } else {
                this.show_error("Bitte Artikel auswählen", "item-input-message");
            }
		});
        
        //Fill Item Field with List Item
        document.querySelectorAll(".item-row").forEach(row => {
            row.addEventListener("click", () => {
                const item_code = row.dataset.item;
                const pl_detail = row.dataset.pl_detail;
                const target_item = this.items.find(item => item.item_code === item_code && item.content.pl_detail == pl_detail);
                this.item_link_field.set_value(item_code);
                document.getElementById("quantity-input").value = target_item.content.qty - target_item.content.stored_qty;
            });
		});
    
        // Delete Item
        document.getElementById("clear-article").addEventListener("click", () => {

            this.item_link_field.set_value("");
            this.item_link_field.set_focus();

        });
    }
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('picking-list-navbar');
        const header_menu_section_content = frappe.render_template("header_menu", {'title': this.label});
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Item Input
        const item_input = document.getElementById('picking-list-input');
        const item_input_content = frappe.render_template("item_input");
        item_input.innerHTML = item_input_content;
        
        //Show Info
        const picking_list_info = document.getElementById('picking-list-info');
        const picking_list_info_content = frappe.render_template("picking_list_info", {'info': this.picking_list_info});
        picking_list_info.innerHTML = picking_list_info_content;
        
        //Show Item Table
        const list_section = document.getElementById('picking-list-list');
        const list_section_content = frappe.render_template("items_list", {'items': this.items});
        list_section.innerHTML = list_section_content;
        
        //Show Bottom Button
        const bottom_button = document.getElementById('picking-list-button');
        const bottom_button_content = frappe.render_template("bottom_button");
        bottom_button.innerHTML = bottom_button_content;
    }
    
    show_specific_dynamic_content() {
        document.getElementById("ok-button").style.backgroundColor = this.colors.picking;
        document.getElementById("action-button").textContent = "Rüsten abschliessen";
        document.getElementById("action-button").style.backgroundColor = this.colors.picking;
        document.getElementById("nav-title").textContent = this.picking_list;
        this.set_progress_colors();
        this.show_dynamic_content();
    }
    
    get_picking_list_items() {
        if (this.picking_list) {
            frappe.call({
                'method': 'seg.seg.page.stock_management.stock_management.get_picking_list_items',
                'args': {
                    'picking_list': this.picking_list
                },
                'callback': (response) => {
                    this.items = response.message.items;
                    this.picking_list_info = response.message.info;
                    this.on_show();
                }
            });
        }
    }
    
    create_link_fields() {
        //Item
        const item_container = document.getElementById("article-input");

        this.item_link_field = frappe.ui.form.make_control({
            parent: item_container,
            df: {
                fieldtype: "Link",
                options: "Item",
                fieldname: "item",
                get_query: () => {
                    let po_items = this.items.map(item => item.item_code);
                    return {
                        filters: {
                            name: ["in", po_items]
                        }
                    };
                },
				change: () => {
                    document.activeElement.blur();
                    this.item = this.item_link_field.get_value();
				}
            },
            only_input: true
        });

        this.item_link_field.make();
        this.item_link_field.refresh();
    }
    
    set_progress_colors() {
        document.querySelectorAll(".item-progress").forEach(element => {

            const item_code = element.id.replace("_amount", "");
            const item = this.items.find(item => item.item_code === item_code);

            if (!item) {
                return;
            }

            const stored_qty = parseFloat(item.content.stored_qty);
            const qty = parseFloat(item.content.qty);

            element.classList.remove(
                "progress-open",
                "progress-partial",
                "progress-done",
                "progress-over"
            );

            if (stored_qty === qty) {
                element.classList.add("progress-done");
            }
            else if (stored_qty === 0) {
                element.classList.add("progress-open");
            }
            else if (stored_qty > qty) {
                element.classList.add("progress-over");
            }
            else {
                element.classList.add("progress-partial");
            }
        });
    }
    
    //Handle Scan Input
    async handle_scan(scan_buffer) {
        if (/^\d+$/.test(scan_buffer)) {
            this.item_dict;
            this.item_dict = await this.translate_item_barcode(scan_buffer);
            if (this.item_dict) {
                this.item_link_field.set_value(this.item_dict[0].item_code);
                //Set Quantity
                const target_item = this.items.find(item => item.item_code === this.item_dict[0].item_code);
                document.getElementById("quantity-input").value = target_item.content.qty;
            } else {
                this.show_error("Artikel konnte nicht gefunden werden.", "item-input-message");
            }
        } else {
            this.show_error("Artikel konnte nicht gefunden werden.", "item-input-message");
        }
    }
    
    create_delivery_note() {
        //Check if Product Bundles are complete
        let miss = false;
        for (let i = 0; i < this.items.length; i++) {
            if ((this.items[i].content.belongs_to_product_bundle) && (this.items[i].content.stored_qty != this.items[i].content.qty)) {
                miss = true
            }
        }
        if (miss) {
            this.show_error("Produkt-Bundle ist nicht komplett.", "button-message");
        } else {
            frappe.call({
                'method': 'seg.seg.page.stock_management.stock_management.create_delivery_note',
                'args': {
                    'picking_list': this.picking_list,
                    'items': this.items
                },
                'callback': (response) => {
                    if ((response.message) && (response.message.success)) {
                        this.show_success("Lieferschein " + response.message.name + " wurde erstellt.", "button-message", () => {frappe.stock_management.load_tab(frappe.stock_management.tab_instances.picking)});
                    } else {
                        this.show_error("Es ist ein Fehler beim erstellen des Lieferscheins aufgetreten. Ein Fehlerbericht wurde erstellt.", "button-message");
                    }
                }
            });
        }
    }
}

//Purchase Receipt - Show Warehouse to Stock Items
class PickingListItem extends PickingList {
	constructor(item, qty, parent_this, grandparent_this) {
		super('picking_list_item', "Quellplatz");
        this.item = item;
        this.starting_qty = qty;
        this.item_dict;
        this.parent_this = parent_this;
        this.grandparent_this = grandparent_this;
        this.warehouses;
        this.multiple_items = false;
        this.item_warehouses;
	}

	init() {
        this.get_item_information(this.item);
        //Get Item Warehouses (to filter Warehouse Link field according to Item or Alternative)
        this.save_item_warehouses(this.item);
	}

	on_show() {
        this.show_subsections();
        this.show_specific_dynamic_content();
        this.add_event_listeners();
        this.create_link_fields();
	}
    
    //Add Event Listeners
    add_event_listeners() {
        //Add General Event handlers
        this.add_general_event_handlers()
        
        //Go back to Picking List
		document.getElementById("nav-back").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.picking_list);
		});
        
        //Cleare Warehouse
        document.getElementById("clear-warehouse").addEventListener("click", () => {
            const warehouseInput = document.getElementById("warehouse-input");

            this.wh_link_field.set_value("");
            this.wh_link_field.set_focus();
        });
        
        //Add Quantity
        document.getElementById("wh-qty-plus").addEventListener("click", () => {
            document.activeElement.blur();
            const quantityInput = document.getElementById("wh-quantity-input");
            const quantity = parseInt(quantityInput.value, 10) || 1;
            quantityInput.value = quantity + 1;
        });
        
        //Remove Quantity
        document.getElementById("wh-qty-minus").addEventListener("click", () => {
            document.activeElement.blur();
            const quantityInput = document.getElementById("wh-quantity-input");
            const quantity = parseInt(quantityInput.value, 10) || 1;
            if (quantity > 1) {
                quantityInput.value = quantity - 1;
            }
        });
        
        //Add picked items
		document.getElementById("wh-ok-button").addEventListener("click", () => {
            if ((this.warehouse) || (!this.item_dict[0].content.is_stock_item)) {
                //Check if multiple Items are avaliable and show selection
                if (this.item_dict.length > 1) {
                    const options = this.item_dict.map((item, index) => ({
                        label: `${item.content.additional_text}`,
                        value: String(index)
                    }));

                    const d = new frappe.ui.Dialog({
                        title: __("Eintrag auswählen"),
                        fields: [
                            {
                                fieldname: "selected_item",
                                fieldtype: "Select",
                                label: __("Artikel / Lager"),
                                options: options.map(option => ({
                                    label: option.label,
                                    value: option.value
                                })),
                                reqd: 1
                            }
                        ],
                        primary_action_label: __("Auswählen"),
                        primary_action: (values) => {
                            document.activeElement.blur();
                            const quantity = document.getElementById("wh-quantity-input").value;
                            this.add_picked_item(quantity, this.item_dict[values.selected_item].content.pl_detail);
                            d.hide();
                        }
                    });

                    d.show();
                } else {
                    document.activeElement.blur();
                    const quantity = document.getElementById("wh-quantity-input").value;
                    this.add_picked_item(quantity);
                }
            } else {
                this.show_error("Bitte Lagerplatz wählen.", "wh-message");
            }
		});
    }
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('picking-list-item-navbar');
        const header_menu_section_content = frappe.render_template("header_menu", {'title': this.label});
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Warehouse Input
        const item_input = document.getElementById('picking-list-item-input');
        const item_input_content = frappe.render_template("warehouse_input", {'title': this.label});
        item_input.innerHTML = item_input_content;
        
        //Show Single Item Table
        const list_section = document.getElementById('picking-list-item-list');
        const list_section_content = frappe.render_template("items_list_without_counter", {'items': this.item_dict});
        list_section.innerHTML = list_section_content;
        
        //Show Warehouse Overview
        this.get_item_warehouses(this.item)
    }
    
    show_specific_dynamic_content() {
        document.getElementById("wh-ok-button").style.backgroundColor = this.colors.picking;
        document.getElementById("wh-quantity-input").value = this.starting_qty;
        document.getElementById("nav-title").textContent = this.label;
        this.show_dynamic_content()
    }
    
    get_item_information(item) {
        frappe.call({
            'method': 'seg.seg.page.stock_management.stock_management.get_picking_list_items',
            'args': {
                'picking_list': this.parent_this.picking_list,
                'item': this.item
            },
            'callback': (response) => {
                this.item_dict = response.message.items;
                this.on_show();
            }
        });
    }
    
    async get_item_warehouses(item) {
        if (this.item) {
            this.warehouses = await this.get_warehouse_overview(item);
            const warehouse_overview = document.getElementById('picking-list-item-wh-overview');
            const warehouse_overview_content = frappe.render_template("warehouse_overview", {'warehouses': this.warehouses});
            warehouse_overview.innerHTML = warehouse_overview_content;
        }
    }
    
    create_link_fields() {
        //Source Warehouse
        const wh_container = document.getElementById("warehouse-input");

        this.wh_link_field = frappe.ui.form.make_control({
            parent: wh_container,
            df: {
                fieldtype: "Link",
                options: "Warehouse",
                fieldname: "warehouse",
                get_query: () => ({
                    
                    filters: {
                        is_group: 0,
                        name: ["in", this.item_warehouses || []]
                    }
                }),
				change: () => {
                    document.activeElement.blur();
                    //Save Entered Warehouse
                    this.warehouse = this.wh_link_field.get_value();
				}
            },
            only_input: true
        });
        
        this.wh_link_field.make();
        this.wh_link_field.refresh();
    }
    
    add_picked_item(new_amount, pl_detail=null) {
        let target_item;
        let success = true;
        if (pl_detail) {
            target_item = this.parent_this.items.find(item => item.item_code === this.item && item.content.pl_detail == pl_detail);
        } else {
            target_item = this.parent_this.items.find(item => item.item_code === this.item);
        }
        let updated_amount;
        if (this.warehouse) {
            //Check if Item is on Stock in selected Warehouse
            const target_wh = this.warehouses.item_warehouses.find(warehouse => warehouse.warehouse === this.warehouse);
            if (target_wh) {
                //Check if Amount is availabale on Warehouse
                if (new_amount > target_wh.qty) {
                    success = false;
                } else {
                    //Check if Stock Amount is used from another position
                    let total_qty = parseInt(new_amount);
                    if (this.item_dict.length > 0) {
                        for (let i = 0; i < this.item_dict.length; i++) {
                            for (let j = 0; j < this.item_dict[i].content.warehouses.length; j++) {
                                if (this.item_dict[i].content.warehouses[j].warehouse == this.warehouse) {
                                    total_qty += this.item_dict[i].content.warehouses[j].qty;
                                }
                            }
                        }
                    }
                    if (total_qty > target_wh.qty) {
                        success = false;
                    } else {
                        //Prepare updated amount
                        //Get already picked amount from selected Warehouse
                        let taget_wh_qty = target_item.content.warehouses.find(warehouse => warehouse.warehouse === this.warehouse);
                        if (taget_wh_qty) {
                            updated_amount = taget_wh_qty['qty'] + parseInt(new_amount);
                        } else {
                            updated_amount = parseInt(new_amount)
                        }
                        //Check if updated amount is avaliable on Warehouse
                        if (updated_amount > target_wh.qty) {
                            success = false;
                        } else {
                            success = true;
                        }
                    }
                }
            } else {
                success = false;
            }
        }
        if (success) {
            this.update_picked_items(new_amount, target_item);
        } else {
            frappe.call({
                'method': 'seg.seg.page.stock_management.stock_management.check_item_alternative',
                'args': {
                    'item_code': this.item,
                    'qty': new_amount
                },
                'callback': (response) => {
                    if (response.message) {
                        let item_alternative = response.message;
                        //Check if Alternative is on Stock on Selected Warehouse
                        let target_warehouse = item_alternative.warehouses.find(wh => wh.warehouse === this.warehouse);
                        if (!target_warehouse) {
                            this.show_error("Alternative nicht an Lagerplatz verfügbar.", "wh-message");
                        } else {
                            if (new_amount > target_warehouse.actual_qty) {
                                this.show_error("Menge der Alternative nicht an Lagerplatz verfügbar.", "wh-message");
                            } else {
                                frappe.confirm(
                                    "Artikelalternative " + item_alternative.item_code + " wird von Lager " + target_warehouse.warehouse + " umgebucht, möchtest du fortfahren?",
                                    () => {
                                        // on yes
                                        this.restock_item_alternative(this.item, item_alternative.item_code, new_amount, this.warehouse, target_item);
                                        window.close();
                                    },
                                    () => {
                                        // on no
                                        return
                                    }
                                )
                            }
                        }
                    } else {
                        this.show_error("Menge nicht an Lagerplatz verfügbar.", "wh-message");
                    }
                }
            });
        }
    }
    
    //Handle Scan Input
    async handle_scan(scan_buffer) {
        let warehouse = scan_buffer + " - SEG";
        this.wh_link_field.set_value(warehouse);
    }
    
    update_picked_items(new_amount, target_item) {
        //add stored qty
        target_item.content['stored_qty'] += parseInt(new_amount);
        if (this.warehouse) {
            //add warehouse information
            const target = target_item.content.warehouses.find(wh => wh.warehouse === this.warehouse);
            if (target) {
                target.qty += parseInt(new_amount);
                //~ this.update_picking_doc(this.parent_this.picking_list, this.item, new_amount, target_item.content.pl_detail, target_item.content.warehouses);
            } else {
                target_item.content.warehouses.push({'warehouse': this.warehouse, 'qty': parseInt(new_amount)});
                //~ this.update_picking_doc(this.parent_this.picking_list, this.item, new_amount, target_item.content.pl_detail, target_item.content.warehouses);
            }
        }
        this.update_picking_doc(this.parent_this.picking_list, this.item, new_amount, target_item.content.pl_detail, target_item.content.warehouses);
    }
    
    update_picking_doc(picking_list, item_code, new_amount, pl_detail, warehouse_dict) {
        frappe.call({
            'method': 'seg.seg.page.stock_management.stock_management.update_picking_list',
            'args': {
                'picking_list': picking_list,
                'item_code': item_code,
                'new_amount': new_amount,
                'pl_detail': pl_detail,
                'warehouse_dict': warehouse_dict
            },
            'callback': (response) => {
                if ((response.message) && (response.message.success)) {
                    this.show_success("Der Artikel wurde erfolgreich dem Rüstschein hinzugefügt.", "wh-message", () => {frappe.stock_management.load_tab(frappe.stock_management.tab_instances.picking_list)});
                } else {
                    this.show_error(response.message.error, "wh-message");
                }
            }
        });
    }
    
    restock_item_alternative(item, alternative_item, new_amount, warehouse, target_item) {
        frappe.call({
            method: 'seg.seg.page.stock_management.stock_management.restock_item_alternative',
            args: {
                'alternative_item': alternative_item,
                'item_code': item,
                'qty': new_amount,
                'warehouse': warehouse
            },
            'callback': (response) => {
                if ((response.message) && (response.message.success)) {
                    this.update_picked_items(new_amount, target_item);
                } else {
                    this.show_error("Menge nicht an Lagerplatz verfügbar.", "wh-message");
                }
            }
        });
    }
    
    save_item_warehouses(item) {
        if (item) {
            frappe.call({
                method: 'seg.seg.page.stock_management.stock_management.get_filter_warehouses',
                args: {
                    'item': item,
                    'check_alternative': true
                },
                callback: (response) => {
                    if (response.message) {
                        this.item_warehouses = response.message;
                    }
                }
            });
        } else {
            this.item_warehouses = [];
        }
    }
}

//Create Sales Order
class CreateSalesOrderPage extends StockManagementClass {
	constructor(key, label) {
		super(key, label);
        this.items = [];
        this.customer;
        this.item_warehouses;
	}

	init() {
		this.on_show()
	}

	on_show() {
        this.show_subsections();
        this.show_dynamic_content();
        this.add_event_listeners();
        this.create_link_fields();
	}
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('create-order-navbar');
        const header_menu_section_content = frappe.render_template("header_menu");
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Create Order Input
        const create_order_input = document.getElementById('create-order-input');
        const create_order_input_content = frappe.render_template("create_order_input");
        create_order_input.innerHTML = create_order_input_content;
        
        this.display_items()
        
        //Show Submit Button
        const create_order_button = document.getElementById('create-order-button');
        const create_order_button_content = frappe.render_template("bottom_button");
        create_order_button.innerHTML = create_order_button_content;
    }
    
    //Add Event Listeners
    add_event_listeners() {
        //Add General Event handlers
        this.add_general_event_handlers()
        
        //Go back to Home <-
		document.getElementById("nav-back").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.home);
		});
        
        // Delete Customer
        document.getElementById("clear-order-customer").addEventListener("click", () => {

            this.customer_link_field.set_value("");
            this.customer_link_field.set_focus();

        });
        
        // Delete Item
        document.getElementById("clear-order-article").addEventListener("click", () => {

            this.item_link_field.set_value("");
            this.item_link_field.set_focus();

        });
        
        // Delete Warehouse
        document.getElementById("clear-order-warehouse").addEventListener("click", () => {

            this.wh_link_field.set_value("");
            this.wh_link_field.set_focus();

        });
        
        //Add Quantity
        document.getElementById("order-qty-plus").addEventListener("click", () => {
            const quantityInput = document.getElementById("order-quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            quantityInput.value = quantity + 1;
        });
        
        //remove Quantity
        document.getElementById("order-qty-minus").addEventListener("click", () => {
            const quantityInput = document.getElementById("order-quantity-input");

            const quantity = parseInt(quantityInput.value, 10) || 1;

            if (quantity > 1) {
                quantityInput.value = quantity - 1;
            }
        });
        
        //Add Item to Order
		document.getElementById("create-order-ok-button").addEventListener("click", () => {
            let item = this.item_link_field.get_value();
            let warehouse = this.wh_link_field.get_value();
            let qty = document.getElementById("order-quantity-input").value;
            if ((!item) || (!warehouse)) {
                this.show_error("Bitte zuerst alle Felder befüllen.", "order-message")
            } else {
                //Add Item to Items
                this.update_items(item, warehouse, parseFloat(qty));
                document.getElementById("order-quantity-input").value = 1;
                this.item_link_field.set_value("");
                this.wh_link_field.set_value("");
            }
		});
        
        //Create Order
		document.getElementById("action-button").addEventListener("click", () => {
            this.create_sales_order();
		});
        
        //Delete Item Row
        document.querySelectorAll(".delete-item-button").forEach(button => {
            button.addEventListener("click", () => {
                const row = button.closest(".item-row");
                const item_code = row.dataset.item;

                this.delete_item(item_code);
            });
        });
    }
    
    //Show Dynamic Content
    show_dynamic_content() {
        document.getElementById("nav-title").textContent = this.label;
        document.getElementById("create-order-ok-button").style.backgroundColor = this.colors.crete_sales_order;
        document.getElementById("nav-back").style.backgroundColor = this.colors.crete_sales_order;
        document.getElementById("mobile-navbar").style.backgroundColor = this.colors.crete_sales_order;
        document.getElementById("action-button").textContent = "Auftrag erstellen";
        //Display Delete Button on Items
        document.querySelectorAll(".delete-item-button").forEach(button => {
            button.style.display = "block";
        });
    }
    
    display_items() {
        //Show Item Table
        const list_section = document.getElementById('create-order-list');
        const list_section_content = frappe.render_template("items_list_with_delete", {'items': this.items});
        list_section.innerHTML = list_section_content;
    }
    
    async update_items(item_code, source_warehouse, qty) {
        //Check if Item is already selected
        const target_item = this.items.find(item => ((item.item_code === item_code) && (item.content.warehouse === source_warehouse)));
        if (target_item) {
            target_item.content['qty'] += qty;
        } else {
            //Create Item Dict
            let item_dict = await this.create_item_dict(item_code);
            item_dict[0].content['warehouse'] = source_warehouse;
            item_dict[0].content['qty'] = qty;
            this.items.push(item_dict[0]);
        }
        this.display_items();
        this.set_delete_handler()
    }
    
    //Check if an Item or Warehouse has been scanned and set value to the right field
    async handle_scan(scan_buffer) {
        if (/^\d+$/.test(scan_buffer)) {
            this.item_dict;
            this.item_dict = await this.translate_item_barcode(scan_buffer);
            if (this.item_dict) {
                this.item_link_field.set_value(this.item_dict[0].item_code);
            } else {
                this.show_error("Artikel konnte nicht gefunden werden.", "transfer-message");
            }
        } else {
            let warehouse = scan_buffer + " - SEG"
            this.wh_link_field.set_value(warehouse);
        }
    }
    
    create_link_fields() {
        //Customer
        const customer_container = document.getElementById("create-order-customer-input");

        this.customer_link_field = frappe.ui.form.make_control({
            parent: customer_container,
            df: {
                fieldtype: "Link",
                options: "Customer",
                fieldname: "customer",
				change: () => {
                    document.activeElement.blur();
                    this.customer = this.customer_link_field.get_value();
				}
            },
            only_input: true
        });

        this.customer_link_field.make();
        this.customer_link_field.refresh();
        
        //Item
        const item_container = document.getElementById("order-article-input");

        this.item_link_field = frappe.ui.form.make_control({
            parent: item_container,
            df: {
                fieldtype: "Link",
                options: "Item",
                fieldname: "item",
                get_query: () => {
                    return {
                        filters: {
                            has_variants: 0
                        }
                    };
                },
				change: () => {
                    document.activeElement.blur();
                    this.save_item_warehouses(this.item_link_field.get_value());
				}
            },
            only_input: true
        });

        this.item_link_field.make();
        this.item_link_field.refresh();
        
        //From Warehouse
        const wh_container = document.getElementById("order-warehouse-input");
        this.wh_link_field = frappe.ui.form.make_control({
            parent: wh_container,
            df: {
                fieldtype: "Link",
                options: "Warehouse",
                fieldname: "from_warehouse",
                get_query: () => ({
                    
                    filters: {
                        is_group: 0,
                        name: ["in", this.item_warehouses || []]
                    }
                }),
				change: () => {
                    document.activeElement.blur();
				}
            },
            only_input: true
        });

        this.wh_link_field.make();
        this.wh_link_field.refresh();
    }
    
    create_sales_order() {
        if ((this.items) && (this.items.length > 0)) {
            if (this.customer) {
                frappe.call({
                    'method': 'seg.seg.page.stock_management.stock_management.create_sales_order',
                    'args': {
                        'customer': this.customer,
                        'items': this.items
                    },
                    'callback': (response) => {
                        if (response.message.success) {
                            this.show_success("Auftrag " + response.message.name + " wurde erfolgreich erstellt.", "button-message");
                            this.items = [];
                            this.customer_link_field.set_value("");
                            this.display_items()
                        } else {
                            this.show_error("Es ist ein Fehler aufgetrete, es wurde ein Fehlerbericht erstellt.", "button-message");
                        }
                    }
                });
            } else {
                this.show_error("Bitte einen Kunden wählen.", "button-message");
            }
        } else {
            this.show_error("Bitte zuerst Artikel hinzufügen.", "button-message");
        }
    }
    
    set_delete_handler() {
        document.querySelectorAll(".item-row").forEach(row => {
            row.addEventListener("click", () => {
                const item_code = row.dataset.item;
                const index = this.items.findIndex(item => item.item_code === item_code);
                if (index !== -1) {
                    this.items.splice(index, 1);
                    this.display_items();
                    this.set_delete_handler();
                }
            });
		});
    }
    
    save_item_warehouses(item) {
        if (item) {
            frappe.call({
                method: 'seg.seg.page.stock_management.stock_management.get_filter_warehouses',
                args: {
                    'item': item
                },
                callback: (response) => {
                    if (response.message) {
                        this.item_warehouses = response.message;
                    }
                }
            });
        } else {
            this.item_warehouses = [];
        }
    }
}

//EAN Management
class EanManagementPage extends StockManagementClass {
	constructor(key, label) {
		super(key, label);
        this.item;
        this.barcode;
	}

	init() {
		this.on_show()
	}

	on_show() {
        this.show_subsections();
        this.show_dynamic_content();
        this.add_event_listeners();
        this.create_link_fields();
	}
    
    show_subsections() {
        //Show Navbar
        const header_menu_section = document.getElementById('ean-management-navbar');
        const header_menu_section_content = frappe.render_template("header_menu", {'title': this.label});
        header_menu_section.innerHTML = header_menu_section_content;
        
        //Show Inpput Section
        const ean_management_input = document.getElementById('ean-management-input');
        const ean_management_content = frappe.render_template("ean_management_input");
        ean_management_input.innerHTML = ean_management_content;
    }
    
    //Add Event Listeners
    add_event_listeners() {        
        //Go back to Home <-
		document.getElementById("nav-back").addEventListener("click", () => {
            frappe.stock_management.load_tab(frappe.stock_management.tab_instances.home);
		});

        // Delete Item
        document.getElementById("clear-ean-article").addEventListener("click", () => {
            this.item_link_field.set_value("");
            this.item_link_field.set_focus();
        });
        
        // Delete Barcode
        document.getElementById("clear-ean-barcode").addEventListener("click", () => {
            document.getElementById("ean-barcode-input").value = "";
            document.getElementById("ean-barcode-input").focus();
            this.barcode = false;
            this.handle_barcode();
        });
        
        document.getElementById("ean-barcode-input").addEventListener("change", () => {
            this.barcode = document.getElementById("ean-barcode-input").value;
            this.handle_barcode();
        });
        
        //Add barcode to Item
		document.getElementById("ean-ok-button").addEventListener("click", () => {
            if ((!this.item) || (!this.barcode)) {
                this.show_error("Bitte Artikel und Barcode angeben.", "ean-message");
            } else {
                //Check if barcode is already used, otherwise add it to item
                frappe.call({
                    'method': 'seg.seg.page.stock_management.stock_management.add_new_barcode',
                    'args': {
                        'item': this.item,
                        'barcode': this.barcode
                    },
                    'callback': (response) => {
                        if ((response.message) && (response.message.success)) {
                            this.show_success("Barcode wurde erfolgreich zu Artikel hinzugefügt.", "ean-message");
                            this.item_link_field.set_value("");
                            this.item_link_field.set_focus();
                            document.getElementById("ean-barcode-input").value = "";
                            document.getElementById("ean-barcode-input").focus();
                            this.barcode = "";
                        } else {
                            this.show_error(response.message.error, "ean-message");
                        }
                    }
                });
            }
		});
    }
    
    //Show Dynamic Content
    show_dynamic_content() {
        document.getElementById("nav-title").textContent = this.label;
        document.getElementById("ean-ok-button").style.backgroundColor = this.colors.ean_management;
        document.getElementById("nav-back").style.backgroundColor = this.colors.ean_management;
        document.getElementById("mobile-navbar").style.backgroundColor = this.colors.ean_management;
        //Add General Event handlers
        this.add_general_event_handlers()
    }
    
    //Check if an Item or Warehouse has been scanned and set value to the right field
    async handle_scan(scan_buffer) {
        //Set Barcode
        document.getElementById("ean-barcode-input").value = scan_buffer;
        this.barcode = scan_buffer;
        this.handle_barcode();
    }
    
    create_link_fields() {
        //Item
        const item_container = document.getElementById("ean-article-input");

        this.item_link_field = frappe.ui.form.make_control({
            parent: item_container,
            df: {
                fieldtype: "Link",
                options: "Item",
                fieldname: "item",
                get_query: () => {
                    return {
                        filters: {
                            has_variants: 0
                        }
                    };
                },
				change: () => {
                    document.activeElement.blur();
                    this.item = this.item_link_field.get_value();
                    this.display_item_list();
                    this.display_button();
                    this.display_barcode_list();
				}
            },
            only_input: true
        });

        this.item_link_field.make();
        this.item_link_field.refresh();
    }
    
    async display_item_list() {
        if (this.item) {
            this.item_dict = await this.create_item_dict(this.item);
        } else {
            this.item_dict = []
        }
        //Show Item Table
        const list_section = document.getElementById('ean-management-list');
        const list_section_content = frappe.render_template("item_list_without_qty", {'items': this.item_dict});
        list_section.innerHTML = list_section_content;
    }
    
    async display_button() {
        if ((this.item) && (this.barcode)) {
            if (this.match) {
                //Show Button
                const button_section = document.getElementById('ean-management-button');
                const button_section_content = frappe.render_template("bottom_button", {'items': this.item_dict});
                button_section.innerHTML = button_section_content;
                document.getElementById("action-button").textContent = "Barcode löschen";
                document.getElementById("action-button").style.backgroundColor = this.colors.ean_management;
                this.add_delete_button_handler()
            } else {
                //Hide Button
                const button_section = document.getElementById('ean-management-button');
                button_section.innerHTML = "";
            }
        } else {
            const button_section = document.getElementById('ean-management-button');
            button_section.innerHTML = "";
        }
    }
    
    async handle_barcode() {
        if (this.barcode) {
            //Check if Barcode has matching Item
            this.item_dict = await this.translate_item_barcode(this.barcode);
            if (this.item_dict) {
                this.item_link_field.set_value(this.item_dict[0].item_code);
                this.match = true;
            } else {
                this.item_link_field.set_value("");
                this.match = false;
            }
        } else {
            this.item_link_field.set_value("");
        }
    }
    
    add_delete_button_handler() {
        //Delete barcode
		document.getElementById("action-button").addEventListener("click", () => {
            if ((!this.item) || (!this.barcode)) {
                this.show_error("Bitte Artikel und Barcode angeben.", "ean-message");
            } else {
                this.delete_barcode(this.item, this.barcode)
            }
		});
    }
    
    async display_barcode_list() {
        if ((this.item) && (!this.barcode)) {
            //Get Barcodes
            this.barcodes = await this.get_barcodes();
            //Display Barcodes List
            const barcode_list_section = document.getElementById('ean-management-barcode-list');
            const barcode_section_content = frappe.render_template("barcode_list", {'barcodes': this.barcodes});
            barcode_list_section.innerHTML = barcode_section_content;
            this.add_delete_events()
        } else {
            const barcode_list_section = document.getElementById('ean-management-barcode-list');
            barcode_list_section.innerHTML = "";
        }
    }
    
    get_barcodes() {
        return new Promise((resolve, reject) => {
            frappe.call({
                'method': 'seg.seg.page.stock_management.stock_management.get_barcodes',
                'args': {
                    'item': this.item
                },
                'callback': (response) => {
                    resolve(response.message);
                }
            });
        });
    }
    
    add_delete_events() {
        //Delete Item Row
        document.querySelectorAll(".ean-delete-button").forEach(button => {
            button.addEventListener("click", () => {
                const row = button.closest(".barcode-row");
                const barcode = row.dataset.barcode;

                this.delete_barcode(this.item, barcode);
            });
        });
    }
    
    delete_barcode(item, barcode) {
        //Check if barcode is matching Item and Delete it
        frappe.call({
            'method': 'seg.seg.page.stock_management.stock_management.delete_barcode',
            'args': {
                'item': item,
                'barcode': barcode
            },
            'callback': (response) => {
                if ((response.message) && (response.message.success)) {
                    this.show_success("Barcode wurde erfolgreich gelöscht.", "ean-message");
                    this.item_link_field.set_value("");
                    this.item_link_field.set_focus();
                    this.barcode = "";
                    document.getElementById("ean-barcode-input").value = "";
                } else {
                    this.show_error(response.message.error, "ean-message");
                }
            }
        });
    }
}
